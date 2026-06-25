import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { materialize } from './materialize'

// End-to-end matrix validator: materializes each combo from variability-matrix
// §6, then runs install → db-test-setup → typecheck → test-unit → test-e2e
// against a dedicated per-combo test database. Prints a green/red matrix.
//
// Postgres: each combo gets its own DB (next_trpc_test_<id>) on a shared server,
// so there is no data contention. E2E is serial (single port 3000), which the
// sequential loop already guarantees.
//
// Env overrides:
//   TEST_PG_URL   base Postgres URL without db (default localhost:5432).
//                 Locally we run the dedicated test PG on 5433.
//   COMBO_WORKDIR where to materialize (default a temp dir).
//   COMBO_FILTER  comma-separated combo ids to run (default: all).

const PG_BASE =
  process.env.TEST_PG_URL ?? 'postgresql://postgres:postgres@localhost:5432'
const WORKDIR =
  process.env.COMBO_WORKDIR ??
  path.join(os.tmpdir(), 'create-next-trpc-combos')

type ComboSpec = {
  id: string
  combo: 'email' | 'social' | 'passwordless' | 'all'
  oauth: string[]
  addons: string[]
}

const COMBOS: ComboSpec[] = [
  { id: 'email', combo: 'email', oauth: [], addons: [] },
  { id: 'social', combo: 'social', oauth: ['google', 'github'], addons: [] },
  { id: 'passwordless', combo: 'passwordless', oauth: [], addons: [] },
  {
    id: 'all',
    combo: 'all',
    oauth: ['google', 'github', 'discord', 'apple'],
    addons: [],
  },
  { id: 'email_2fa', combo: 'email', oauth: [], addons: ['2fa'] },
  {
    id: 'social_2fa_org',
    combo: 'social',
    oauth: ['google', 'github'],
    addons: ['2fa', 'organization'],
  },
]

const STAGES = ['typecheck', 'test-unit', 'test-e2e'] as const
type Stage = (typeof STAGES)[number]
type Result = Record<Stage, 'pass' | 'fail' | 'skip'>

function writeEnvTest(dir: string, dbName: string): void {
  const lines = [
    `DATABASE_URL="${PG_BASE}/${dbName}"`,
    'NODE_ENV="test"',
    'BETTER_AUTH_SECRET="test-secret-not-for-production-00000000000000"',
    'BETTER_AUTH_URL="http://localhost:3000"',
    'APP_URL="http://localhost:3000"',
    '',
  ]
  fs.writeFileSync(path.join(dir, '.env.test'), lines.join('\n'))
}

function run(cmd: string, dir: string): void {
  execSync(cmd, { cwd: dir, stdio: 'inherit', env: process.env })
}

function tryStage(cmd: string, dir: string): 'pass' | 'fail' {
  try {
    execSync(cmd, { cwd: dir, stdio: 'inherit', env: process.env })
    return 'pass'
  } catch {
    return 'fail'
  }
}

// Playwright's webServer command pipes through `tee`, which can leave the
// `next` child orphaned holding port 3000 after a run. Across sequential
// combos that collides ("port already used"). Free it before/after each e2e.
function freePort(port: number): void {
  try {
    execSync(`lsof -ti tcp:${port} | xargs kill -9`, { stdio: 'ignore' })
  } catch {
    // nothing listening — fine
  }
}

async function main(): Promise<void> {
  const filter = process.env.COMBO_FILTER?.split(',').map((s) => s.trim())
  const combos = filter
    ? COMBOS.filter((c) => filter.includes(c.id))
    : COMBOS

  fs.mkdirSync(WORKDIR, { recursive: true })
  const results: Record<string, Result | null> = {}

  for (const c of combos) {
    const out = path.join(WORKDIR, c.id)
    fs.rmSync(out, { recursive: true, force: true })
    console.log(`\n=== combo: ${c.id} ===`)

    const result: Result = {
      typecheck: 'skip',
      'test-unit': 'skip',
      'test-e2e': 'skip',
    }

    try {
      await materialize({
        combo: c.combo,
        oauthProviders: c.oauth,
        addons: c.addons,
        projectName: `test-${c.id}`,
        outDir: out,
      })
      writeEnvTest(out, `next_trpc_test_${c.id}`)
      run('pnpm install --prefer-offline --silent', out)
      run('pnpm db-test-setup', out)
    } catch (err) {
      console.error(`[${c.id}] setup failed:`, err)
      // Leave results[c.id] null so the matrix counts this combo as red.
      results[c.id] = null
      continue
    }

    // Setup OK — only now record the result object the stages fill in.
    results[c.id] = result

    result.typecheck = tryStage('pnpm typecheck', out)
    result['test-unit'] = tryStage('pnpm exec vitest run', out)
    freePort(3000)
    result['test-e2e'] = tryStage(
      'PLAYWRIGHT_HEADLESS=1 pnpm exec playwright test',
      out,
    )
    freePort(3000)
  }

  // Matrix
  console.log('\n\n===== COMBO MATRIX =====')
  const cell = (s: 'pass' | 'fail' | 'skip') =>
    s === 'pass' ? '✓' : s === 'fail' ? '✗' : '–'
  console.log(['combo'.padEnd(16), ...STAGES.map((s) => s.padEnd(11))].join(''))
  let anyRed = false
  for (const c of combos) {
    const r = results[c.id]
    if (!r) {
      anyRed = true
      console.log(`${c.id.padEnd(16)}SETUP FAILED`)
      continue
    }
    const row = STAGES.map((s) => {
      if (r[s] === 'fail') anyRed = true
      return cell(r[s]).padEnd(11)
    })
    console.log([c.id.padEnd(16), ...row].join(''))
  }
  console.log('========================')

  process.exit(anyRed ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
