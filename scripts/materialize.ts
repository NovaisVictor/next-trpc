#!/usr/bin/env tsx
/**
 * Combo materializer for the `create-next-trpc` scaffolder.
 *
 * Assembles a project from `template/base/` plus a resolved set of
 * `template/extras/<feature>/` directories. See `docs/extras-contract.md`
 * (file/patch/dep format + sentinel table) and `docs/plano-extracao-cli.md`
 * (§2.1 combo→feature resolution) for the canonical contract.
 */

import * as fs from 'node:fs'
import * as path from 'node:path'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Combo = 'email' | 'social' | 'passwordless' | 'all'

export interface MaterializeOptions {
  combo: Combo
  /** OAuth providers (e.g. ['google','github']) — only relevant for social|all. */
  oauthProviders: string[]
  /** Subset of ['2fa','organization']. */
  addons: string[]
  projectName: string
  outDir: string
  /** Override the template root (defaults to repo `template/`). Used by tests. */
  templateDir?: string
}

export interface MaterializeResult {
  features: string[]
  callbacks: string[]
}

interface InsertAtSentinelOp {
  op: 'insert-at-sentinel'
  file: string
  sentinel: string
  content: string
}

interface RemoveKeyOp {
  op: 'remove-key'
  file: string
  key: string
}

interface AppendColumnOp {
  op: 'append-column'
  file: string
  content: string
}

interface RemoveBetweenSentinelsOp {
  op: 'remove-between-sentinels'
  file: string
  /** Sentinel token opening the block (line removed too). */
  start: string
  /** Sentinel token closing the block (line removed too). */
  end: string
}

interface ReplaceBetweenSentinelsOp {
  op: 'replace-between-sentinels'
  file: string
  /** Sentinel token opening the block (line removed too). */
  start: string
  /** Sentinel token closing the block (line removed too). */
  end: string
  /** Replacement inserted at the block's position, indented to `start`. */
  content: string
}

type PatchOp =
  | InsertAtSentinelOp
  | RemoveKeyOp
  | AppendColumnOp
  | RemoveBetweenSentinelsOp
  | ReplaceBetweenSentinelsOp

interface DepsFile {
  dependencies?: Record<string, string>
  env?: Record<string, string>
  envExample?: string[]
  callbacks?: string[]
}

// ---------------------------------------------------------------------------
// Feature resolution (doc §2.1)
// ---------------------------------------------------------------------------

/**
 * Resolves a combo + addons into the ordered list of atomic feature dirs
 * under `template/extras/`.
 *
 *   email        -> []
 *   social       -> oauthProviders.map(p => `oauth-${p}`)
 *   passwordless -> ['magic-link', 'passkey']
 *   all          -> ['magic-link', 'passkey', ...oauth-<p>]
 *
 * Addons (`2fa`, `organization`) are appended in the order given.
 */
export function resolveFeatures(
  combo: Combo,
  oauthProviders: string[],
  addons: string[],
): string[] {
  const oauth = oauthProviders.map((p) => `oauth-${p}`)

  let features: string[]
  switch (combo) {
    case 'email':
      features = []
      break
    case 'social':
      features = [...oauth]
      break
    case 'passwordless':
      features = ['magic-link', 'passkey']
      break
    case 'all':
      features = ['magic-link', 'passkey', ...oauth]
      break
    default: {
      const exhaustive: never = combo
      throw new Error(`Unknown combo: ${String(exhaustive)}`)
    }
  }

  return [...features, ...addons]
}

// ---------------------------------------------------------------------------
// Filesystem helpers
// ---------------------------------------------------------------------------

const COPY_IGNORE = new Set(['node_modules', '.next', 'tmp'])

function copyDir(
  src: string,
  dest: string,
  opts: { ignoreNames?: Set<string>; failOnCollision?: boolean } = {},
): void {
  const { ignoreNames, failOnCollision } = opts
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (ignoreNames?.has(entry.name)) continue
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, opts)
    } else if (entry.isSymbolicLink()) {
      fs.symlinkSync(fs.readlinkSync(srcPath), destPath)
    } else {
      if (failOnCollision && fs.existsSync(destPath)) {
        throw new Error(
          `File collision: refusing to overwrite existing file '${destPath}'.`,
        )
      }
      fs.copyFileSync(srcPath, destPath)
    }
  }
}

function readJson<T>(file: string): T {
  const raw = fs.readFileSync(file, 'utf8')
  try {
    return JSON.parse(raw) as T
  } catch (err) {
    throw new Error(
      `Invalid JSON in '${file}': ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

// ---------------------------------------------------------------------------
// Patch operations
// ---------------------------------------------------------------------------

/** Leading-whitespace prefix of a line. */
function leadingIndent(line: string): string {
  const match = line.match(/^[ \t]*/)
  return match ? match[0] : ''
}

/**
 * Inserts `content` immediately before the line containing `<sentinel>`
 * (in either a line-comment or a JSX-comment form),
 * inheriting the sentinel line's indentation. Each inserted line is prefixed
 * with that indentation. Multiple inserts at the same sentinel accumulate (the
 * sentinel line stays in place until final cleanup), preserving resolution order.
 */
function applyInsertAtSentinel(outDir: string, op: InsertAtSentinelOp): void {
  const filePath = path.join(outDir, op.file)
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `insert-at-sentinel: target file '${op.file}' does not exist in output.`,
    )
  }
  const original = fs.readFileSync(filePath, 'utf8')
  const eol = original.includes('\r\n') ? '\r\n' : '\n'
  const lines = original.split(/\r?\n/)

  // The sentinel appears either as a line comment (`// @extras:x`) in .ts/.tsx
  // logic or as a JSX comment (`{/* @extras:x */}`) inside markup. Match on the
  // sentinel token itself, which is unique enough across both forms.
  const idx = lines.findIndex((line) => line.includes(op.sentinel))
  if (idx === -1) {
    throw new Error(
      `insert-at-sentinel: sentinel '${op.sentinel}' not found in '${op.file}'. ` +
        `Expected a line containing '${op.sentinel}'.`,
    )
  }

  const indent = leadingIndent(lines[idx])
  const insertedLines = op.content
    .split(/\r?\n/)
    .map((l) => (l.length > 0 ? indent + l : l))

  lines.splice(idx, 0, ...insertedLines)
  fs.writeFileSync(filePath, lines.join(eol))
}

/**
 * Removes a top-level key (and its value) from an object literal in `file`.
 *
 * Strategy: find `key` (or `"key"`/`'key'`) followed by optional whitespace and
 * a `:`. From the start of the value, if it begins with an opening bracket
 * (`{` `[` `(`), consume to the balanced closing one (tracking string literals
 * and escapes so brackets inside strings don't miscount). Otherwise consume a
 * simple value up to the next top-level comma or the object's closing `}`.
 * Then swallow a trailing comma and the (now empty) line. Idempotent: a no-op
 * when the key is absent.
 */
function applyRemoveKey(outDir: string, op: RemoveKeyOp): void {
  const filePath = path.join(outDir, op.file)
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `remove-key: target file '${op.file}' does not exist in output.`,
    )
  }
  let src = fs.readFileSync(filePath, 'utf8')

  const keyRe = new RegExp(
    `(^|[\\s,{])(?:["']?)${escapeRegex(op.key)}(?:["']?)\\s*:`,
    'm',
  )
  const match = keyRe.exec(src)
  if (!match) return // idempotent

  // Position of the key name (skip the leading separator captured in group 1).
  const keyStart = match.index + match[1].length
  // Index just after the colon.
  const colonEnd = match.index + match[0].length

  // Skip whitespace to the start of the value.
  let i = colonEnd
  while (i < src.length && /\s/.test(src[i])) i++

  const open = src[i]
  const closers: Record<string, string> = { '{': '}', '[': ']', '(': ')' }
  let valueEnd: number

  if (closers[open]) {
    valueEnd = findBalanced(src, i, open, closers[open])
  } else {
    // Simple value: read until top-level comma or the enclosing object's `}`.
    valueEnd = findSimpleValueEnd(src, i)
  }

  // Swallow a trailing comma after the value.
  let end = valueEnd
  while (end < src.length && /\s/.test(src[end]) && src[end] !== '\n') end++
  if (src[end] === ',') end++

  src = src.slice(0, keyStart) + src.slice(end)

  // Remove a now-empty line left behind (whitespace-only between newlines).
  src = src.replace(/^[ \t]*\r?\n/m, (m, offset: number) => {
    // Only collapse the blank line at the removal site, not arbitrary ones.
    return offset >= keyStart - 1 && offset <= keyStart + 1 ? '' : m
  })
  // Generic cleanup: collapse a line that became only whitespace at keyStart.
  src = collapseBlankLineAt(src, keyStart)

  fs.writeFileSync(filePath, src)
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Given `src[start]` is an opening delimiter `open`, returns the index just
 * past its matching `close`, honoring nested delimiters and string literals.
 */
function findBalanced(
  src: string,
  start: number,
  open: string,
  close: string,
): number {
  let depth = 0
  let i = start
  let stringChar: string | null = null
  while (i < src.length) {
    const c = src[i]
    if (stringChar) {
      if (c === '\\') {
        i += 2
        continue
      }
      if (c === stringChar) stringChar = null
      i++
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      stringChar = c
      i++
      continue
    }
    if (c === open) depth++
    else if (c === close) {
      depth--
      if (depth === 0) return i + 1
    }
    i++
  }
  throw new Error(
    `remove-key: unbalanced '${open}' starting at offset ${start}.`,
  )
}

/**
 * Reads a non-bracketed value from `start` until a top-level comma or the
 * closing `}` of the enclosing object, respecting string literals.
 */
function findSimpleValueEnd(src: string, start: number): number {
  let i = start
  let stringChar: string | null = null
  while (i < src.length) {
    const c = src[i]
    if (stringChar) {
      if (c === '\\') {
        i += 2
        continue
      }
      if (c === stringChar) stringChar = null
      i++
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      stringChar = c
      i++
      continue
    }
    if (c === ',' || c === '}' || c === '\n') return i
    i++
  }
  return i
}

/** If the line containing offset `at` is now whitespace-only, remove it. */
function collapseBlankLineAt(src: string, at: number): string {
  const lineStart = src.lastIndexOf('\n', Math.max(0, at - 1)) + 1
  let lineEnd = src.indexOf('\n', lineStart)
  if (lineEnd === -1) lineEnd = src.length
  const line = src.slice(lineStart, lineEnd)
  if (line.trim() === '') {
    // Drop the line and its trailing newline (if any).
    const cut = lineEnd < src.length ? lineEnd + 1 : lineEnd
    return src.slice(0, lineStart) + src.slice(cut)
  }
  return src
}

/**
 * Appends a column line before the closing `}` of the columns object in a
 * Drizzle schema. The columns object is the first `{` after `pgTable(`.
 */
function applyAppendColumn(outDir: string, op: AppendColumnOp): void {
  const filePath = path.join(outDir, op.file)
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `append-column: target file '${op.file}' does not exist in output.`,
    )
  }
  const src = fs.readFileSync(filePath, 'utf8')

  const tableIdx = src.indexOf('pgTable(')
  if (tableIdx === -1) {
    throw new Error(`append-column: no 'pgTable(' found in '${op.file}'.`)
  }
  const objStart = src.indexOf('{', tableIdx)
  if (objStart === -1) {
    throw new Error(
      `append-column: no columns object '{' found after pgTable( in '${op.file}'.`,
    )
  }
  const objEnd = findBalanced(src, objStart, '{', '}') - 1 // index of `}`

  // Find start of the line that holds the closing brace, to inherit indent.
  const braceLineStart = src.lastIndexOf('\n', objEnd) + 1
  const closingIndent = leadingIndent(src.slice(braceLineStart, objEnd + 1))
  const eol = src.includes('\r\n') ? '\r\n' : '\n'

  // Ensure the line before `}` ends with a comma so the new column is valid.
  let before = src.slice(0, braceLineStart)
  const trimmedBefore = before.replace(/[ \t\r\n]*$/, '')
  if (
    trimmedBefore.length > 0 &&
    !trimmedBefore.endsWith(',') &&
    !trimmedBefore.endsWith('{')
  ) {
    before = `${trimmedBefore},${eol}`
  } else {
    before = `${trimmedBefore}${eol}`
  }

  const columnLine = op.content
  const after = src.slice(braceLineStart)
  const newSrc = `${before}${columnLine}${eol}${closingIndent}${after.slice(leadingIndent(after).length)}`
  fs.writeFileSync(filePath, newSrc)
}

/**
 * Removes the inclusive block between the `start` and `end` sentinel lines
 * (both marker lines are dropped along with everything in between). Used by the
 * `passwordless` combo to strip the email+password UI that the base ships.
 * Fails loudly if either sentinel is missing so a stale patch can't silently
 * leave the block in place.
 */
/**
 * Locates the inclusive `[start, end]` line range for a sentinel block, or
 * throws (with `label` for context) if either marker is missing.
 */
function findSentinelBlock(
  lines: string[],
  start: string,
  end: string,
  file: string,
  label: string,
): { startIdx: number; endIdx: number } {
  const startIdx = lines.findIndex((line) => line.includes(start))
  if (startIdx === -1) {
    throw new Error(`${label}: start sentinel '${start}' not found in '${file}'.`)
  }
  const endIdx = lines.findIndex(
    (line, i) => i > startIdx && line.includes(end),
  )
  if (endIdx === -1) {
    throw new Error(
      `${label}: end sentinel '${end}' not found after '${start}' in '${file}'.`,
    )
  }
  return { startIdx, endIdx }
}

function applyRemoveBetweenSentinels(
  outDir: string,
  op: RemoveBetweenSentinelsOp,
): void {
  const filePath = path.join(outDir, op.file)
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `remove-between-sentinels: target file '${op.file}' does not exist in output.`,
    )
  }
  const original = fs.readFileSync(filePath, 'utf8')
  const eol = original.includes('\r\n') ? '\r\n' : '\n'
  const lines = original.split(/\r?\n/)

  const { startIdx, endIdx } = findSentinelBlock(
    lines,
    op.start,
    op.end,
    op.file,
    'remove-between-sentinels',
  )

  lines.splice(startIdx, endIdx - startIdx + 1)
  fs.writeFileSync(filePath, lines.join(eol))
}

/**
 * Replaces a sentinel block (both markers included) with `content`, indented to
 * match the `start` marker line. Used by the `2fa` extra to point the sign-up
 * redirect at the post-signup 2FA setup page.
 */
function applyReplaceBetweenSentinels(
  outDir: string,
  op: ReplaceBetweenSentinelsOp,
): void {
  const filePath = path.join(outDir, op.file)
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `replace-between-sentinels: target file '${op.file}' does not exist in output.`,
    )
  }
  const original = fs.readFileSync(filePath, 'utf8')
  const eol = original.includes('\r\n') ? '\r\n' : '\n'
  const lines = original.split(/\r?\n/)

  const { startIdx, endIdx } = findSentinelBlock(
    lines,
    op.start,
    op.end,
    op.file,
    'replace-between-sentinels',
  )

  const indent = leadingIndent(lines[startIdx])
  const inserted = op.content
    .split(/\r?\n/)
    .map((l) => (l.length > 0 ? indent + l : l))

  lines.splice(startIdx, endIdx - startIdx + 1, ...inserted)
  fs.writeFileSync(filePath, lines.join(eol))
}

function applyPatches(
  outDir: string,
  ops: PatchOp[],
  featureDir: string,
): void {
  for (const op of ops) {
    switch (op.op) {
      case 'insert-at-sentinel':
        applyInsertAtSentinel(outDir, op)
        break
      case 'remove-key':
        applyRemoveKey(outDir, op)
        break
      case 'append-column':
        applyAppendColumn(outDir, op)
        break
      case 'remove-between-sentinels':
        applyRemoveBetweenSentinels(outDir, op)
        break
      case 'replace-between-sentinels':
        applyReplaceBetweenSentinels(outDir, op)
        break
      default: {
        const unknown = op as { op?: string }
        throw new Error(
          `Unknown patch op '${unknown.op}' in '${featureDir}/patches.json'.`,
        )
      }
    }
  }
}

// ---------------------------------------------------------------------------
// deps.json merge
// ---------------------------------------------------------------------------

function mergeDeps(outDir: string, deps: DepsFile): string[] {
  // 1. dependencies -> package.json (dedup: keep existing version)
  if (deps.dependencies && Object.keys(deps.dependencies).length > 0) {
    const pkgPath = path.join(outDir, 'package.json')
    const pkg = readJson<{ dependencies?: Record<string, string> }>(pkgPath)
    pkg.dependencies ??= {}
    for (const [name, version] of Object.entries(deps.dependencies)) {
      if (!(name in pkg.dependencies)) {
        pkg.dependencies[name] = version
      }
    }
    // Keep dependencies sorted for stable output.
    pkg.dependencies = Object.fromEntries(
      Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)),
    )
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  }

  // 2. env -> src/server/env.ts at sentinel @extras:env-vars
  if (deps.env && Object.keys(deps.env).length > 0) {
    for (const [key, zodExpr] of Object.entries(deps.env)) {
      applyInsertAtSentinel(outDir, {
        op: 'insert-at-sentinel',
        file: 'src/server/env.ts',
        sentinel: '@extras:env-vars',
        content: `${key}: ${zodExpr},`,
      })
    }
  }

  // 3. envExample -> .env.example (append)
  if (deps.envExample && deps.envExample.length > 0) {
    const envExamplePath = path.join(outDir, '.env.example')
    let existing = fs.existsSync(envExamplePath)
      ? fs.readFileSync(envExamplePath, 'utf8')
      : ''
    if (existing.length > 0 && !existing.endsWith('\n')) existing += '\n'
    fs.writeFileSync(
      envExamplePath,
      `${existing}${deps.envExample.join('\n')}\n`,
    )
  }

  // 4. callbacks -> accumulated and returned
  return deps.callbacks ?? []
}

// ---------------------------------------------------------------------------
// Sentinel cleanup
// ---------------------------------------------------------------------------

/**
 * Removes every line still containing an unfilled `@extras:` sentinel,
 * including the JSX variant `{/* @extras:... *​/}`. Walks all files under
 * `outDir` (skipping ignored dirs).
 */
function cleanupSentinels(outDir: string): void {
  for (const file of walkFiles(outDir)) {
    let content: string
    try {
      content = fs.readFileSync(file, 'utf8')
    } catch {
      continue
    }
    if (!content.includes('@extras:')) continue
    const eol = content.includes('\r\n') ? '\r\n' : '\n'
    const trailingNewline = /\r?\n$/.test(content)
    const kept = content
      .split(/\r?\n/)
      .filter((line) => !line.includes('@extras:'))
    let out = kept.join(eol)
    if (trailingNewline) out += eol
    fs.writeFileSync(file, out)
  }
}

function* walkFiles(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (COPY_IGNORE.has(entry.name) || entry.name === '.git') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      yield* walkFiles(full)
    } else if (entry.isFile()) {
      yield full
    }
  }
}

// ---------------------------------------------------------------------------
// package.json name
// ---------------------------------------------------------------------------

function setProjectName(outDir: string, projectName: string): void {
  const pkgPath = path.join(outDir, 'package.json')
  const pkg = readJson<Record<string, unknown>>(pkgPath)
  pkg.name = projectName
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

function defaultTemplateDir(): string {
  // scripts/ lives next to template/ in the repo root.
  return path.resolve(import.meta.dirname ?? __dirname, '..', 'template')
}

export async function materialize(
  opts: MaterializeOptions,
): Promise<MaterializeResult> {
  const templateDir = opts.templateDir ?? defaultTemplateDir()
  const baseDir = path.join(templateDir, 'base')
  const extrasDir = path.join(templateDir, 'extras')

  if (!fs.existsSync(baseDir)) {
    throw new Error(`Template base dir not found: '${baseDir}'.`)
  }

  // 1. Resolve features.
  const features = resolveFeatures(opts.combo, opts.oauthProviders, opts.addons)

  // 2. Copy base -> outDir.
  fs.mkdirSync(opts.outDir, { recursive: true })
  copyDir(baseDir, opts.outDir, { ignoreNames: COPY_IGNORE })

  // 3. Apply each feature in resolution order.
  const callbacks: string[] = []
  for (const feature of features) {
    const featureDir = path.join(extrasDir, feature)
    if (!fs.existsSync(featureDir)) {
      throw new Error(
        `Feature '${feature}' not found in '${extrasDir}'. ` +
          `Resolved from combo='${opts.combo}'.`,
      )
    }

    // 3a. files/ (fail on collision)
    const filesDir = path.join(featureDir, 'files')
    if (fs.existsSync(filesDir)) {
      copyDir(filesDir, opts.outDir, { failOnCollision: true })
    }

    // 3b. patches.json
    const patchesPath = path.join(featureDir, 'patches.json')
    if (fs.existsSync(patchesPath)) {
      const ops = readJson<PatchOp[]>(patchesPath)
      if (!Array.isArray(ops)) {
        throw new Error(`'${feature}/patches.json' must be a JSON array.`)
      }
      applyPatches(opts.outDir, ops, feature)
    }

    // 3c. deps.json
    const depsPath = path.join(featureDir, 'deps.json')
    if (fs.existsSync(depsPath)) {
      const deps = readJson<DepsFile>(depsPath)
      callbacks.push(...mergeDeps(opts.outDir, deps))
    }
  }

  // 3d. Combo-level tweaks: passwordless drops email+password sign-in (doc §4.4).
  // Removes the backend key AND the base's password UI (form + its import) from
  // login/signup, leaving the shared email field, magic-link and passkey. The
  // signup page stays valid — new accounts are created via magic-link.
  if (opts.combo === 'passwordless') {
    applyPatches(
      opts.outDir,
      [
        { op: 'remove-key', file: 'src/auth.ts', key: 'emailAndPassword' },
        {
          op: 'remove-between-sentinels',
          file: 'src/pages/login.tsx',
          start: '@extras:login-pw-imports-start',
          end: '@extras:login-pw-imports-end',
        },
        {
          op: 'remove-between-sentinels',
          file: 'src/pages/login.tsx',
          start: '@extras:login-pw-form-start',
          end: '@extras:login-pw-form-end',
        },
        {
          op: 'remove-between-sentinels',
          file: 'src/pages/signup.tsx',
          start: '@extras:signup-pw-imports-start',
          end: '@extras:signup-pw-imports-end',
        },
        {
          op: 'remove-between-sentinels',
          file: 'src/pages/signup.tsx',
          start: '@extras:signup-pw-form-start',
          end: '@extras:signup-pw-form-end',
        },
      ],
      'passwordless',
    )
  }

  // 4. Cleanup unfilled sentinels.
  cleanupSentinels(opts.outDir)

  // 5. Set project name.
  setProjectName(opts.outDir, opts.projectName)

  // 6. Return.
  return { features, callbacks }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv: string[]): MaterializeOptions {
  const get = (name: string): string | undefined => {
    const prefix = `--${name}=`
    const arg = argv.find((a) => a.startsWith(prefix))
    return arg ? arg.slice(prefix.length) : undefined
  }
  const list = (name: string): string[] => {
    const v = get(name)
    return v
      ? v
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : []
  }

  const combo = get('combo')
  if (!combo)
    throw new Error('Missing required --combo=<email|social|passwordless|all>.')
  if (!['email', 'social', 'passwordless', 'all'].includes(combo)) {
    throw new Error(`Invalid --combo='${combo}'.`)
  }
  const out = get('out')
  if (!out) throw new Error('Missing required --out=<dir>.')
  const name = get('name') ?? path.basename(out)

  return {
    combo: combo as Combo,
    oauthProviders: list('oauth'),
    addons: list('addons'),
    outDir: path.resolve(out),
    projectName: name,
  }
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2))
  const { features, callbacks } = await materialize(opts)

  console.log(`✅ Materialized '${opts.combo}' into ${opts.outDir}`)
  console.log(`\nFeatures (${features.length}):`)
  for (const f of features) console.log(`  - ${f}`)

  if (callbacks.length > 0) {
    console.log(`\nOAuth callback URLs to register (${callbacks.length}):`)
    for (const cb of callbacks) console.log(`  - ${cb}`)
  } else {
    console.log('\nNo OAuth callback URLs to register.')
  }
}

// Run only when invoked directly (not when imported by tests).
const invokedDirectly =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('materialize.ts') ||
    process.argv[1].endsWith('materialize.js'))

if (invokedDirectly) {
  main().catch((err) => {
    console.error(`❌ ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  })
}
