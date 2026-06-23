import { afterEach, beforeEach, vi } from 'vitest'
import { anonCaller } from '~/server/routers/test-context'
import { resetDb } from '~/test/reset-db'

// After materialization the `oauth-discord` patch adds a `discord` flag to the
// `enabledProviders` handler that reads `process.env.DISCORD_CLIENT_ID` /
// `DISCORD_CLIENT_SECRET` at request time. Because it reads at runtime,
// `vi.stubEnv` controls the result per test.

beforeEach(resetDb)
afterEach(() => vi.unstubAllEnvs())

test('discord enabled when client id and secret are set', async () => {
  vi.stubEnv('DISCORD_CLIENT_ID', 'x')
  vi.stubEnv('DISCORD_CLIENT_SECRET', 'y')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ discord: true })
})

test('discord disabled when env vars are missing', async () => {
  vi.stubEnv('DISCORD_CLIENT_ID', '')
  vi.stubEnv('DISCORD_CLIENT_SECRET', '')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ discord: false })
})
