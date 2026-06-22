import { TRPCError, initTRPC } from '@trpc/server'
import '~/lib/zod-config'
import { transformer } from '~/utils/transformer'
import type { Context } from './context'

const t = initTRPC.context<Context>().create({
  transformer,
  errorFormatter({ shape }) {
    return shape
  },
})

export const router = t.router
export const mergeRouters = t.mergeRouters
export const createCallerFactory = t.createCallerFactory

type UserRole = 'user' | 'manager' | 'admin'

const ROLE_HIERARCHY: Record<UserRole, number> = {
  user: 0,
  manager: 1,
  admin: 2,
}

const requireAuth = t.middleware(({ ctx, next }) => {
  if (!ctx.user || !ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  return next({
    ctx: {
      user: ctx.user,
      session: ctx.session,
    },
  })
})

const requireRole = (role: UserRole) =>
  t.middleware(({ ctx, next }) => {
    if (!ctx.user || !ctx.session) {
      throw new TRPCError({ code: 'UNAUTHORIZED' })
    }
    const userRole = (ctx.user.role as UserRole | undefined) ?? 'user'
    if (ROLE_HIERARCHY[userRole] < ROLE_HIERARCHY[role]) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: `Requires role: ${role}`,
      })
    }
    return next({ ctx: { user: ctx.user, session: ctx.session } })
  })

const requireActiveOrg = t.middleware(({ ctx, next }) => {
  if (!ctx.user || !ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  const orgId = (ctx.session as { activeOrganizationId?: string | null })
    .activeOrganizationId
  if (!orgId) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'No active organization',
    })
  }
  return next({
    ctx: {
      user: ctx.user,
      session: ctx.session,
      organization: { id: orgId },
    },
  })
})

const require2FA = t.middleware(({ ctx, next }) => {
  if (!ctx.user || !ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  if (!(ctx.user as { twoFactorEnabled?: boolean }).twoFactorEnabled) {
    throw new TRPCError({ code: 'FORBIDDEN', message: '2FA_REQUIRED' })
  }
  return next({ ctx: { user: ctx.user, session: ctx.session } })
})

export const publicProcedure = t.procedure
export const protectedProcedure = t.procedure.use(requireAuth)
export const managerProcedure = t.procedure.use(requireRole('manager'))
export const adminProcedure = t.procedure.use(requireRole('admin'))
export const orgProcedure = t.procedure.use(requireActiveOrg)
export const twoFactorProcedure = t.procedure.use(require2FA)
