import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import postgres from 'postgres'
import { materialize } from './materialize'

// Prepares ONE combo as a real dev project you can click through by hand.
// Materializes → creates a dedicated dev DB → writes .env (NODE_ENV=development,
// so auth links are printed to the console) → installs → pushes schema → seeds.
// Then prints how to start it. It does NOT run `pnpm dev` (you drive the
// terminal/browser).
//
// Usage:
//   pnpm try-combo --combo=all --oauth=google,github --addons=2fa,organization
//   pnpm try-combo --combo=email --addons=2fa
//
// Env overrides:
//   TRY_PG_URL   base Postgres URL without db (default localhost:5433 — the
//                local test container). A dev DB next_trpc_dev_<id> is created.
//   TRY_DIR      where to materialize (default ~/next-trpc-try/<id>).
//   GOOGLE_CLIENT_ID / *_SECRET, GITHUB_*, DISCORD_*, APPLE_*  — pass real
//                OAuth creds to make those provider buttons appear & work.

function arg(name: string): string | undefined {
  const p = `--${name}=`
  const a = process.argv.find((x) => x.startsWith(p))
  return a ? a.slice(p.length) : undefined
}
function list(name: string): string[] {
  const v = arg(name)
  return v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []
}

async function ensureDevDb(baseUrl: string, dbName: string): Promise<void> {
  const adminUrl = new URL(baseUrl)
  adminUrl.pathname = '/postgres'
  const sql = postgres(adminUrl.toString(), { max: 1 })
  try {
    const exists = await sql`SELECT 1 FROM pg_database WHERE datname = ${dbName}`
    if (exists.length === 0) {
      await sql.unsafe(`CREATE DATABASE "${dbName}"`)
      console.log(`[dev-db] created ${dbName}`)
    } else {
      console.log(`[dev-db] ${dbName} already exists (reusing)`)
    }
  } finally {
    await sql.end()
  }
}

async function main(): Promise<void> {
  const combo = (arg('combo') ?? 'email') as
    | 'email'
    | 'social'
    | 'passwordless'
    | 'all'
  const oauth = list('oauth')
  const addons = list('addons')
  const id = [combo, ...oauth, ...addons].join('-')

  const pgBase = process.env.TRY_PG_URL ?? 'postgresql://postgres:postgres@localhost:5433'
  const dbName = `next_trpc_dev_${id.replace(/[^a-z0-9]+/gi, '_')}`
  const outDir = process.env.TRY_DIR ?? path.join(os.homedir(), 'next-trpc-try', id)

  console.log(`\n▶ Preparing combo "${id}" at ${outDir}\n`)
  fs.rmSync(outDir, { recursive: true, force: true })
  const { features } = await materialize({
    combo,
    oauthProviders: oauth,
    addons,
    projectName: `try-${id}`,
    outDir,
  })

  await ensureDevDb(pgBase, dbName)

  // OAuth creds from the environment (optional) — only written if present.
  const oauthEnv: string[] = []
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(GOOGLE|GITHUB|DISCORD|APPLE)_/.test(k) && v) {
      oauthEnv.push(`${k}="${v}"`)
    }
  }

  const env = [
    `DATABASE_URL="${pgBase}/${dbName}"`,
    'NODE_ENV="development"',
    'BETTER_AUTH_SECRET="dev-secret-change-me-0000000000000000000000"',
    'BETTER_AUTH_URL="http://localhost:3000"',
    'APP_URL="http://localhost:3000"',
    ...(process.env.RESEND_API_KEY ? [`RESEND_API_KEY="${process.env.RESEND_API_KEY}"`] : []),
    ...oauthEnv,
    '',
  ]
  fs.writeFileSync(path.join(outDir, '.env'), env.join('\n'))

  const run = (cmd: string) => execSync(cmd, { cwd: outDir, stdio: 'inherit', env: process.env })
  console.log('\n▶ Installing deps...')
  run('pnpm install')
  console.log('\n▶ Pushing schema...')
  run('pnpm db-migrate-dev')
  console.log('\n▶ Seeding...')
  try {
    run('pnpm db-seed')
  } catch {
    console.log('(seed skipped/failed — not fatal)')
  }

  console.log(`\n✅ Ready. Features: ${features.join(', ') || '(base only)'}\n`)
  console.log('Start it (auth emails print to the console as [verify-email]/[magic-link]/[org-invite]/...):')
  console.log(`\n  cd ${outDir} && pnpm dev\n`)
  console.log('Then open http://localhost:3000\n')
  if (oauth.length && oauthEnv.length === 0) {
    console.log('⚠ OAuth selected but no creds in env — provider buttons stay hidden.')
    console.log('  Re-run with e.g. GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... pnpm try-combo --combo=...\n')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
