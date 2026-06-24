import { config as loadEnv } from 'dotenv'
import { type PlaywrightTestConfig, devices } from '@playwright/test'

// Load the test env at the very top so both the Playwright process and the
// webServer it spawns inherit the dedicated test database (port 5433) and
// NODE_ENV=test. `override` wins over any ambient .env values.
loadEnv({ path: '.env.test', override: true })

const opts = {
  // launch headless on CI, in browser locally
  headless: !!process.env.CI || !!process.env.PLAYWRIGHT_HEADLESS,
}

// Pipe the server's stdout+stderr into a log file the dev-mailbox helper tails
// for the `[verify-email] … → …`-style links auth.ts logs in test/dev.
const serverCommand = process.env.CI ? 'npm run start:test' : 'npm run dev:test'

const config: PlaywrightTestConfig = {
  testDir: './playwright',
  timeout: 60e3,
  outputDir: './playwright/test-results',
  globalSetup: './playwright/global-setup.ts',
  // 'github' for GitHub Actions CI to generate annotations; 'list' locally.
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    ...devices['Desktop Chrome'],
    headless: opts.headless,
    baseURL: 'http://localhost:3000',
    video: 'on',
  },
  retries: process.env.CI ? 3 : 0,
  webServer: {
    command: `${serverCommand} 2>&1 | tee playwright/.dev-logs.txt`,
    reuseExistingServer: Boolean(process.env.TEST_LOCAL === '1'),
    port: 3000,
    timeout: 120e3,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.DATABASE_URL ?? '',
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? '',
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
      APP_URL: process.env.APP_URL ?? 'http://localhost:3000',
    },
  },
}

export default config
