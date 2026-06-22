import type { inferProcedureInput } from '@trpc/server'
import { db } from '~/database/client'
import { users } from '~/database/schema'
import { createContextInner } from '../context'
import type { AppRouter } from './_app'
import { createCaller } from './_app'

const TEST_USER_ID = '11111111-1111-1111-1111-111111111111'

async function ensureTestUser() {
  await db
    .insert(users)
    .values({
      id: TEST_USER_ID,
      name: 'Test User',
      email: 'test@example.com',
      emailVerified: true,
      role: 'user',
    })
    .onConflictDoNothing({ target: users.id })
}

test('add requires auth', async () => {
  const ctx = await createContextInner({ user: null, session: null, headers: new Headers() })
  const caller = createCaller(ctx)

  await expect(
    caller.post.add({ title: 'unauth', text: 'should fail' }),
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
})

test('add and get post (authenticated)', async () => {
  await ensureTestUser()

  const ctx = await createContextInner({
    // biome-ignore lint/suspicious/noExplicitAny: test only — minimal session shape
    user: { id: TEST_USER_ID, name: 'Test User', role: 'user' } as any,
    // biome-ignore lint/suspicious/noExplicitAny: test only
    session: { id: 'test-session', userId: TEST_USER_ID } as any,
    headers: new Headers(),
  })
  const caller = createCaller(ctx)

  const input: inferProcedureInput<AppRouter['post']['add']> = {
    text: 'hello test',
    title: 'hello test',
  }

  const post = await caller.post.add(input)
  const byId = await caller.post.byId({ id: post.id })

  expect(byId.title).toBe(input.title)
  expect(byId.text).toBe(input.text)
  expect(byId.authorName).toBe('Test User')
})
