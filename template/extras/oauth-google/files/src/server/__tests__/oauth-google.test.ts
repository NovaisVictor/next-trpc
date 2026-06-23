import { afterEach, beforeEach, vi } from 'vitest'
import { anonCaller } from '~/server/routers/test-context'
import { resetDb } from '~/test/reset-db'

// After materialization the `oauth-google` patch adds a `google` flag to the
// `enabledProviders` handler that reads `process.env.GOOGLE_CLIENT_ID` /
// `GOOGLE_CLIENT_SECRET` at request time. Because it reads at runtime,
// `vi.stubEnv` controls the result per test.

beforeEach(resetDb)
afterEach(() => vi.unstubAllEnvs())

test('google enabled when client id and secret are set', async () => {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'x')
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'y')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ google: true })
})

test('google disabled when env vars are missing', async () => {
  vi.stubEnv('GOOGLE_CLIENT_ID', '')
  vi.stubEnv('GOOGLE_CLIENT_SECRET', '')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ google: false })
})
