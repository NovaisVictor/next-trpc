import { afterEach, beforeEach, vi } from 'vitest'
import { anonCaller } from '~/server/routers/test-context'
import { resetDb } from '~/test/reset-db'

// After materialization the `oauth-apple` patch adds an `apple` flag to the
// `enabledProviders` handler that reads the four Apple env vars
// (CLIENT_ID/TEAM_ID/KEY_ID/PRIVATE_KEY) at request time. Because it reads at
// runtime, `vi.stubEnv` controls the result per test.

beforeEach(resetDb)
afterEach(() => vi.unstubAllEnvs())

test('apple enabled when all four credentials are set', async () => {
  vi.stubEnv('APPLE_CLIENT_ID', 'com.example.app')
  vi.stubEnv('APPLE_TEAM_ID', 'TEAM123')
  vi.stubEnv('APPLE_KEY_ID', 'KEY123')
  vi.stubEnv('APPLE_PRIVATE_KEY', '-----BEGIN PRIVATE KEY-----')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ apple: true })
})

test('apple disabled when any credential is missing', async () => {
  vi.stubEnv('APPLE_CLIENT_ID', 'com.example.app')
  vi.stubEnv('APPLE_TEAM_ID', 'TEAM123')
  vi.stubEnv('APPLE_KEY_ID', 'KEY123')
  vi.stubEnv('APPLE_PRIVATE_KEY', '')

  const caller = await anonCaller()
  const providers = await caller.auth.enabledProviders()

  expect(providers).toMatchObject({ apple: false })
})
