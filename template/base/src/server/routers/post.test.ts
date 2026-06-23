import type { inferProcedureInput } from '@trpc/server'
import { beforeEach } from 'vitest'
import { resetDb } from '~/test/reset-db'
import type { AppRouter } from './_app'
import { anonCaller, callerFor, ensureUser } from './test-context'

beforeEach(resetDb)

test('add requires auth', async () => {
  const caller = await anonCaller()

  await expect(
    caller.post.add({ title: 'unauth', text: 'should fail' }),
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
})

test('add and get post (authenticated)', async () => {
  const user = await ensureUser()
  const caller = await callerFor({ user: { id: user.id } })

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
