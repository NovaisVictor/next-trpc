import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'

/**
 * Playwright global setup. Runs once before the webServer starts:
 *   1. Resets the dev-logs file the dev-mailbox helper tails, so links from a
 *      previous run can't leak into this one.
 *   2. Prepares the dedicated test database (create-if-missing + schema push)
 *      and seeds it, giving every run a clean, known state.
 *
 * Both `db-test-setup` and `db-seed:test` load `.env.test` themselves, so the
 * test DB (port 5433) is targeted regardless of ambient env.
 */
export default function globalSetup(): void {
  const logFile = path.join(__dirname, '.dev-logs.txt')
  fs.writeFileSync(logFile, '')

  const run = (cmd: string) =>
    execSync(cmd, { stdio: 'inherit', env: process.env })

  run('npm run db-test-setup')
  run('npm run db-seed:test')
}
