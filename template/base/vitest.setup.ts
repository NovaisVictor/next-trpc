import { config } from 'dotenv'

// Loads the test environment BEFORE any app import: env.ts validates and
// client.ts connects at import time, so DATABASE_URL must be the test DB by then.
// Runs as a Vitest setupFile (before the test file's module graph is evaluated).
config({ path: '.env', quiet: true })
config({ path: '.env.test', override: true, quiet: true })

// Fail-closed: never let a test suite touch a non-test database.
if (!process.env.DATABASE_URL?.includes('_test')) {
  throw new Error(
    'Refusing to run tests: DATABASE_URL does not point to a *_test database. ' +
      'Create a .env.test (see .env.test.example).',
  )
}
