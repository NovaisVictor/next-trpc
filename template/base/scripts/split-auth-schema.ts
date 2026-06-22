#!/usr/bin/env bun
/**
 * Reads ./tmp/auth-schema.ts (output from `@better-auth/cli generate`)
 * and splits it into per-table files in src/database/schema/<plural>.ts.
 *
 * Transformations:
 *  - text("id").primaryKey()         → uuid("id").primaryKey().defaultRandom()
 *  - text("<x>_id").references(...)  → uuid("<x>_id").references(...)
 *  - timestamp("created_at").notNull() (no default)  → adds .defaultNow()
 *  - Appends `export type X = typeof <table>.$inferSelect` / `$inferInsert`
 *
 * Owned tables (users, sessions) are NOT overwritten — script only reports
 * missing columns the plugin expects.
 *
 * Posts (domain entity) is never touched.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const INPUT = path.join(process.cwd(), 'tmp/auth-schema.ts')
const SCHEMA_DIR = path.join(process.cwd(), 'src/database/schema')
const BARREL = path.join(SCHEMA_DIR, 'index.ts')

const OWNED_TABLES = new Set(['users', 'sessions'])
const DOMAIN_TABLES = new Set(['posts'])

if (!existsSync(INPUT)) {
  console.error(`[split-auth-schema] missing ${INPUT}`)
  process.exit(1)
}

const source = readFileSync(INPUT, 'utf-8')

// ─── Balanced-delimiter extractor ─────────────────────────────────────────

function extractBalanced(
  text: string,
  startIdx: number,
  open: string,
  close: string,
): { body: string; end: number } {
  const openIdx = text.indexOf(open, startIdx)
  if (openIdx < 0) throw new Error(`no opening ${open} after ${startIdx}`)
  let depth = 0
  let inString: string | null = null
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (ch === inString && text[i - 1] !== '\\') inString = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch
      continue
    }
    if (ch === open) depth++
    else if (ch === close) {
      depth--
      if (depth === 0) return { body: text.slice(openIdx + 1, i), end: i + 1 }
    }
  }
  throw new Error('unbalanced delimiters')
}

function splitTopLevelArgs(args: string): string[] {
  const parts: string[] = []
  let depthParen = 0
  let depthBrace = 0
  let depthBracket = 0
  let inString: string | null = null
  let last = 0
  for (let i = 0; i < args.length; i++) {
    const ch = args[i]
    if (inString) {
      if (ch === inString && args[i - 1] !== '\\') inString = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch
      continue
    }
    if (ch === '(') depthParen++
    else if (ch === ')') depthParen--
    else if (ch === '{') depthBrace++
    else if (ch === '}') depthBrace--
    else if (ch === '[') depthBracket++
    else if (ch === ']') depthBracket--
    else if (
      ch === ',' &&
      depthParen === 0 &&
      depthBrace === 0 &&
      depthBracket === 0
    ) {
      parts.push(args.slice(last, i).trim())
      last = i + 1
    }
  }
  const tail = args.slice(last).trim()
  if (tail) parts.push(tail)
  return parts
}

// ─── Parse types ──────────────────────────────────────────────────────────

type ParsedTable = {
  varName: string
  sqlName: string
  columnsBody: string // inside { ... }
  tail: string | null // 3rd arg (table) => [...]
}

type ParsedRelations = {
  varName: string
  targetTable: string
  raw: string
}

function parseTables(src: string): ParsedTable[] {
  const tables: ParsedTable[] = []
  const re = /export\s+const\s+(\w+)\s*=\s*pgTable\s*\(/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src)) !== null) {
    const varName = m[1]
    const parenStart = m.index + m[0].length - 1
    const { body: args } = extractBalanced(src, parenStart, '(', ')')
    const parts = splitTopLevelArgs(args)
    if (parts.length < 2) continue

    const sqlMatch = parts[0].match(/^["'`]([^"'`]+)["'`]$/)
    if (!sqlMatch) continue
    const sqlName = sqlMatch[1]

    // parts[1] = `{ ... }` columns
    const columnsBody = parts[1].replace(/^\{/, '').replace(/\}$/, '').trim()

    const tail = parts.length > 2 ? parts.slice(2).join(', ') : null
    tables.push({ varName, sqlName, columnsBody, tail })
  }
  return tables
}

function parseRelations(src: string): ParsedRelations[] {
  const rels: ParsedRelations[] = []
  const re = /export\s+const\s+(\w+Relations)\s*=\s*relations\s*\(/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src)) !== null) {
    const parenStart = m.index + m[0].length - 1
    const { body: args, end } = extractBalanced(src, parenStart, '(', ')')
    const parts = splitTopLevelArgs(args)
    if (parts.length < 2) continue
    const targetTable = parts[0].trim()
    const raw = src.slice(m.index, end) + (src[end] === ';' ? '' : '')
    rels.push({ varName: m[1], targetTable, raw })
  }
  return rels
}

// ─── Transformations ──────────────────────────────────────────────────────

function splitColumnEntries(cols: string): string[] {
  // Split by top-level commas (respecting nested parens/braces/strings)
  return splitTopLevelArgs(cols).filter((s) => s.length > 0)
}

function transformColumns(cols: string): {
  out: string
  imports: Set<string>
  references: Set<string>
} {
  const imports = new Set<string>()
  const references = new Set<string>()

  for (const refMatch of cols.matchAll(/references\(\s*\(\)\s*=>\s*(\w+)\.id/g)) {
    references.add(refMatch[1])
  }

  // Per-column transformation so we only swap text→uuid where there's an actual FK
  // (or it's the PK named "id").
  const entries = splitColumnEntries(cols)
  const transformed = entries.map((entry) => {
    let e = entry

    // PK: <name>: text("id").primaryKey()  →  uuid("id").primaryKey().defaultRandom()
    if (/text\((["'`])id\1\)\.primaryKey\(\)/.test(e)) {
      e = e.replace(
        /text\((["'`])id\1\)\.primaryKey\(\)/,
        'uuid($1id$1).primaryKey().defaultRandom()',
      )
    }

    // FK: only if this column entry contains .references(() => X.id)
    if (/\.references\(\s*\(\)\s*=>\s*\w+\.id/.test(e)) {
      e = e.replace(/text\(((["'`]).*?_id\2)\)/, 'uuid($1)')
    }

    // created_at default
    e = e.replace(
      /timestamp\((["'`].*?created_at["'`])\)\.notNull\(\)/,
      'timestamp($1).defaultNow().notNull()',
    )
    // bare createdAt: timestamp(...) (no chain) → add .defaultNow().notNull()
    if (/createdAt:\s*timestamp\((["'`].*?["'`])\)\s*,?\s*$/.test(e)) {
      e = e.replace(
        /timestamp\((["'`].*?["'`])\)\s*$/,
        'timestamp($1).defaultNow().notNull()',
      )
    }
    return e
  })

  const out = transformed.join(',\n    ')

  if (/\buuid\(/.test(out)) imports.add('uuid')
  if (/\btext\(/.test(out)) imports.add('text')
  if (/\btimestamp\(/.test(out)) imports.add('timestamp')
  if (/\bboolean\(/.test(out)) imports.add('boolean')
  if (/\binteger\(/.test(out)) imports.add('integer')

  return { out, imports, references }
}

function pascal(s: string): string {
  return s
    .replace(/_([a-z])/g, (_m, c) => c.toUpperCase())
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/s$/, '')
}

function kebab(s: string): string {
  // Convert camelCase or snake_case to kebab-case.
  return s
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase()
}

function relationDependencies(raw: string): Set<string> {
  const deps = new Set<string>()
  for (const m of raw.matchAll(/\bmany\(\s*(\w+)\s*\)/g)) deps.add(m[1])
  for (const m of raw.matchAll(/\bone\(\s*(\w+)\s*,/g)) deps.add(m[1])
  for (const m of raw.matchAll(/fields:\s*\[\s*(\w+)\./g)) deps.add(m[1])
  for (const m of raw.matchAll(/references:\s*\[\s*(\w+)\./g)) deps.add(m[1])
  return deps
}

function buildFile(
  table: ParsedTable,
  rels: ParsedRelations[],
): string {
  const { out: cols, imports, references } = transformColumns(table.columnsBody)
  imports.add('pgTable')
  if (table.tail && /\bindex\(/.test(table.tail)) imports.add('index')
  if (table.tail && /\buniqueIndex\(/.test(table.tail))
    imports.add('uniqueIndex')

  const lines: string[] = []
  const sortedImports = [...imports].sort()
  lines.push(`import { ${sortedImports.join(', ')} } from 'drizzle-orm/pg-core'`)

  const myRelations = rels.filter((r) => r.targetTable === table.varName)
  const fkImports = new Set<string>()
  for (const ref of references) if (ref !== table.varName) fkImports.add(ref)
  for (const r of myRelations) {
    for (const dep of relationDependencies(r.raw)) {
      if (dep !== table.varName) fkImports.add(dep)
    }
  }

  const sortedFkImports = [...fkImports].sort()
  if (sortedFkImports.length > 0) {
    for (const ref of sortedFkImports) {
      lines.push(`import { ${ref} } from './${kebab(ref)}'`)
    }
  }

  if (myRelations.length > 0) {
    lines.push(`import { relations } from 'drizzle-orm'`)
  }

  lines.push('')

  if (table.tail) {
    lines.push(`export const ${table.varName} = pgTable(`)
    lines.push(`  '${table.sqlName}',`)
    lines.push(`  {`)
    lines.push(`    ${cols},`)
    lines.push(`  },`)
    lines.push(`  ${table.tail.trim()},`)
    lines.push(`)`)
  } else {
    lines.push(`export const ${table.varName} = pgTable('${table.sqlName}', {`)
    lines.push(`  ${cols},`)
    lines.push(`})`)
  }
  lines.push('')

  for (const r of myRelations) {
    lines.push(r.raw.trim())
    lines.push('')
  }

  const typeName = pascal(table.varName)
  lines.push(`export type ${typeName} = typeof ${table.varName}.$inferSelect`)
  lines.push(`export type New${typeName} = typeof ${table.varName}.$inferInsert`)
  lines.push('')

  return lines.join('\n')
}

function ownedReport(table: ParsedTable): string[] {
  const existingPath = path.join(SCHEMA_DIR, `${table.varName}.ts`)
  if (!existsSync(existingPath)) {
    return [`  ⚠ ${table.varName}.ts not found — create it from plugin schema`]
  }
  const existing = readFileSync(existingPath, 'utf-8')
  const generatedCols = new Set<string>()
  for (const m of table.columnsBody.matchAll(/^\s*(\w+):\s*\w+\s*\(/gm)) {
    generatedCols.add(m[1])
  }
  const missing: string[] = []
  for (const col of generatedCols) {
    const re = new RegExp(`\\b${col}\\s*:\\s*\\w+\\s*\\(`)
    if (!re.test(existing)) missing.push(col)
  }
  if (missing.length === 0) return [`  ✓ ${table.varName}: in sync`]
  return [
    `  ⚠ ${table.varName}: missing columns from plugin: ${missing.join(', ')}`,
    `    add them manually to src/database/schema/${table.varName}.ts`,
  ]
}

function updateBarrel(plugin: string[]) {
  const required = new Set<string>(plugin)
  for (const owned of OWNED_TABLES) required.add(kebab(owned))
  for (const domain of DOMAIN_TABLES) required.add(kebab(domain))
  const lines = [...required].sort().map((n) => `export * from './${n}'`)
  writeFileSync(BARREL, `${lines.join('\n')}\n`)
}

function main() {
  const tables = parseTables(source)
  const rels = parseRelations(source)

  console.log(`[split-auth-schema] parsed ${tables.length} tables`)

  const written: string[] = []
  const ownedMsgs: string[] = []
  for (const t of tables) {
    if (DOMAIN_TABLES.has(t.varName)) continue
    if (OWNED_TABLES.has(t.varName)) {
      ownedMsgs.push(...ownedReport(t))
      continue
    }
    const content = buildFile(t, rels)
    const fileName = kebab(t.varName)
    const outPath = path.join(SCHEMA_DIR, `${fileName}.ts`)
    writeFileSync(outPath, content)
    written.push(fileName)
    console.log(`  wrote ${path.relative(process.cwd(), outPath)}`)
  }

  updateBarrel(written)
  console.log(`  wrote ${path.relative(process.cwd(), BARREL)}`)

  if (ownedMsgs.length > 0) {
    console.log('\n[owned tables]')
    for (const msg of ownedMsgs) console.log(msg)
  }
  console.log('\nNext: bun run db-migrate-dev')
}

main()
