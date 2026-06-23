import { createContextInner } from '~/server/context'
import { createCallerFactory, router, twoFactorProcedure } from '~/server/trpc'

// `twoFactorProcedure` is exported by the base trpc setup but no router in the
// generated project uses it. To exercise the middleware in isolation we mount a
// minimal router here and drive it with synthetic contexts.

const testRouter = router({
  ping: twoFactorProcedure.query(({ ctx }) => ctx.user.id),
})

const createCaller = createCallerFactory(testRouter)

const USER_ID = '11111111-1111-1111-1111-111111111111'

async function callerFor(opts: { twoFactorEnabled: boolean }) {
  const ctx = await createContextInner({
    // biome-ignore lint/suspicious/noExplicitAny: test only — minimal user shape
    user: { id: USER_ID, twoFactorEnabled: opts.twoFactorEnabled } as any,
    // biome-ignore lint/suspicious/noExplicitAny: test only — minimal session shape
    session: { id: 'test-session', userId: USER_ID } as any,
    headers: new Headers(),
  })
  return createCaller(ctx)
}

async function anonCaller() {
  const ctx = await createContextInner({
    user: null,
    session: null,
    headers: new Headers(),
  })
  return createCaller(ctx)
}

test('twoFactorProcedure rejects anonymous callers', async () => {
  const caller = await anonCaller()

  await expect(caller.ping()).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
})

test('twoFactorProcedure forbids users without 2FA enabled', async () => {
  const caller = await callerFor({ twoFactorEnabled: false })

  await expect(caller.ping()).rejects.toMatchObject({
    code: 'FORBIDDEN',
    message: '2FA_REQUIRED',
  })
})

test('twoFactorProcedure allows users with 2FA enabled', async () => {
  const caller = await callerFor({ twoFactorEnabled: true })

  await expect(caller.ping()).resolves.toBe(USER_ID)
})
