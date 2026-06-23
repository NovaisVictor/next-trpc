import { execSync } from 'node:child_process'

// Runs once per test run (Vitest runner process): ensures the test database
// exists and has the current schema. Delegates to the shared setup script.
export default function setup() {
  execSync('tsx scripts/test-db-setup.ts', {
    stdio: 'inherit',
    env: process.env,
  })
}
