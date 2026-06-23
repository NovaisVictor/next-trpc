import { beforeEach } from 'vitest'
import { resetDb } from '~/test/reset-db'
import { anonCaller, callerFor } from './test-context'

beforeEach(resetDb)

test('enabledProviders returns an object', async () => {
  const caller = await anonCaller()

  const providers = await caller.auth.enabledProviders()

  expect(providers).toBeTypeOf('object')
  expect(providers).not.toBeNull()
})

test('setPassword requires auth', async () => {
  const caller = await anonCaller()

  await expect(
    caller.auth.setPassword({ newPassword: 'a-valid-password' }),
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
})

test('setPassword rejects a short password (Zod validation)', async () => {
  const caller = await callerFor()

  await expect(
    caller.auth.setPassword({ newPassword: 'short' }),
  ).rejects.toMatchObject({ code: 'BAD_REQUEST' })
})

// The success path is intentionally not tested here: `auth.api.setPassword`
// requires the authenticated user to already have a credential (email+password)
// account in the BetterAuth store. The synthetic test context only injects a
// session/user shape — there is no real credential account — so any valid
// password would fail inside BetterAuth, not exercise a true success path.
// Covering it would mean standing up a full BetterAuth sign-up flow, which
// belongs in an e2e suite, not this integration test.
