import { db } from '~/database/client'
import { users } from '~/database/schema'
import { createContextInner } from '../context'
import { createCaller } from './_app'

// Shared test helpers for tRPC integration tests. Centralizes the synthetic
// user/session shapes so suites (incl. extras) don't repeat the `as any` casts
// and can drive middleware checks (orgProcedure, twoFactorProcedure).

export const DEFAULT_USER_ID = '11111111-1111-1111-1111-111111111111'

type UserOverrides = Partial<{
  id: string
  name: string
  email: string
  role: string
  twoFactorEnabled: boolean
}>

type SessionOverrides = Partial<{
  id: string
  activeOrganizationId: string | null
}>

export async function ensureUser(overrides: UserOverrides = {}) {
  const user = {
    id: overrides.id ?? DEFAULT_USER_ID,
    name: overrides.name ?? 'Test User',
    email: overrides.email ?? 'test@example.com',
    emailVerified: true,
    role: overrides.role ?? 'user',
    twoFactorEnabled: overrides.twoFactorEnabled ?? false,
  }
  await db.insert(users).values(user).onConflictDoNothing({ target: users.id })
  return user
}

export async function anonCaller() {
  const ctx = await createContextInner({
    user: null,
    session: null,
    headers: new Headers(),
  })
  return createCaller(ctx)
}

export async function callerFor(
  opts: { user?: UserOverrides; session?: SessionOverrides } = {},
) {
  const userId = opts.user?.id ?? DEFAULT_USER_ID
  const user = {
    id: userId,
    name: opts.user?.name ?? 'Test User',
    role: opts.user?.role ?? 'user',
    twoFactorEnabled: opts.user?.twoFactorEnabled ?? false,
  }
  const session = {
    id: opts.session?.id ?? 'test-session',
    userId,
    activeOrganizationId: opts.session?.activeOrganizationId ?? null,
  }
  const ctx = await createContextInner({
    // biome-ignore lint/suspicious/noExplicitAny: test only — minimal session shape
    user: user as any,
    // biome-ignore lint/suspicious/noExplicitAny: test only — minimal session shape
    session: session as any,
    headers: new Headers(),
  })
  return createCaller(ctx)
}
