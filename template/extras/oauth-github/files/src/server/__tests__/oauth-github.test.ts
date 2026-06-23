import { afterEach, beforeEach, vi } from 'vitest'
import { anonCaller } from '~/server/routers/test-context'
import { resetDb } from '~/test/reset-db'

// After materialization the `oauth-github` patch adds a `github` flag to the
// `enabledProviders` handler that reads `process.env.GITHUB_CLIENT_ID` /
// `GITHUB_CLIENT_SECRET` at request time. Because it reads at runtime,
// `vi.stubEnv` controls the result per test.

beforeEach(resetDb)
afterEach(() => vi.unstubAllEnvs())

test('github enabled when client id and secret are set', async () => {
  vi.stubEnv('GITHUB_CLIENT_ID', 'x')
  vi.stubEnv('GITHUB_CLIENT_SECRET', 'y')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ github: true })
})

test('github disabled when env vars are missing', async () => {
  vi.stubEnv('GITHUB_CLIENT_ID', '')
  vi.stubEnv('GITHUB_CLIENT_SECRET', '')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ github: false })
})
