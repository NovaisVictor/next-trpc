import { execSync } from 'node:child_process'
import { config } from 'dotenv'

// Single source of truth for preparing the test database: load .env.test,
// guard, create the DB if missing, then push the current schema.
// Used by `pnpm db-test-setup`, the Vitest globalSetup, and the combo harness.
config({ path: '.env', quiet: true })
config({ path: '.env.test', override: true, quiet: true })

if (!process.env.DATABASE_URL?.includes('_test')) {
  throw new Error(
    'db-test-setup: DATABASE_URL does not point to a *_test database.',
  )
}

execSync('tsx scripts/ensure-test-db.ts', {
  stdio: 'inherit',
  env: process.env,
})
execSync('drizzle-kit push --force', { stdio: 'inherit', env: process.env })
