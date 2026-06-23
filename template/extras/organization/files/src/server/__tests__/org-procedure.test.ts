import { createContextInner } from '~/server/context'
import { createCallerFactory, orgProcedure, router } from '~/server/trpc'

// `orgProcedure` is exported by the base trpc setup but no router in the
// generated project uses it. To exercise the middleware in isolation we mount a
// minimal router here and drive it with synthetic contexts.

const testRouter = router({
  ping: orgProcedure.query(({ ctx }) => ctx.organization.id),
})

const createCaller = createCallerFactory(testRouter)

const USER_ID = '11111111-1111-1111-1111-111111111111'
const ORG_ID = '22222222-2222-2222-2222-222222222222'

async function callerFor(opts: { activeOrganizationId: string | null }) {
  const ctx = await createContextInner({
    // biome-ignore lint/suspicious/noExplicitAny: test only — minimal user shape
    user: { id: USER_ID } as any,
    session: {
      id: 'test-session',
      userId: USER_ID,
      activeOrganizationId: opts.activeOrganizationId,
      // biome-ignore lint/suspicious/noExplicitAny: test only — minimal session shape
    } as any,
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

test('orgProcedure rejects anonymous callers', async () => {
  const caller = await anonCaller()

  await expect(caller.ping()).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
})

test('orgProcedure requires an active organization', async () => {
  const caller = await callerFor({ activeOrganizationId: null })

  await expect(caller.ping()).rejects.toMatchObject({ code: 'BAD_REQUEST' })
})

test('orgProcedure injects ctx.organization.id from the session', async () => {
  const caller = await callerFor({ activeOrganizationId: ORG_ID })

  await expect(caller.ping()).resolves.toBe(ORG_ID)
})
