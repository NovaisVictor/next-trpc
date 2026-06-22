---
description: Middleware tRPC para BetterAuth - protectedProcedure, adminProcedure, managerProcedure, orgProcedure, twoFactorProcedure. Use quando precisar proteger procedures, verificar roles, ou injetar session/user no contexto tRPC.
---

# tRPC Auth Middleware

Equivalente tRPC dos macros Elysia (`auth: true`, `auth: 'admin'`, `activeOrg: true`, `authWith2FA: true`).

## 1. createContext carrega session

`src/server/context.ts`:

```ts
import type * as trpcNext from '@trpc/server/adapters/next'
import { auth } from '~/auth'

type CreateContextOptions = {
  user: typeof auth.$Infer.Session.user | null
  session: typeof auth.$Infer.Session.session | null
}

export async function createContextInner(opts: CreateContextOptions) {
  return {
    user: opts.user,
    session: opts.session,
  }
}

export type Context = Awaited<ReturnType<typeof createContextInner>>

export async function createContext(
  opts: trpcNext.CreateNextContextOptions,
): Promise<Context> {
  const session = await auth.api.getSession({
    headers: new Headers(opts.req.headers as Record<string, string>),
  })

  return await createContextInner({
    user: session?.user ?? null,
    session: session?.session ?? null,
  })
}
```

> `auth.api.getSession` aceita `Headers` (Web API). Em Next.js pages router, converter `req.headers` para `new Headers(...)`.

## 2. Chain de procedures protegidas

`src/server/trpc.ts`:

```ts
import { initTRPC, TRPCError } from '@trpc/server'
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

// ─── Procedures ─────────────────────────────────────────────────────────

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
    if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' })
    const userRole = (ctx.user.role as UserRole | undefined) ?? 'user'
    if (ROLE_HIERARCHY[userRole] < ROLE_HIERARCHY[role]) {
      throw new TRPCError({ code: 'FORBIDDEN', message: `Requires role: ${role}` })
    }
    return next({ ctx: { user: ctx.user, session: ctx.session! } })
  })

const requireActiveOrg = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user || !ctx.session) throw new TRPCError({ code: 'UNAUTHORIZED' })
  const orgId = (ctx.session as { activeOrganizationId?: string | null }).activeOrganizationId
  if (!orgId) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'No active organization' })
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
  if (!ctx.user || !ctx.session) throw new TRPCError({ code: 'UNAUTHORIZED' })
  if (!(ctx.user as { twoFactorEnabled?: boolean }).twoFactorEnabled) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: '2FA_REQUIRED',
    })
  }
  return next({ ctx: { user: ctx.user, session: ctx.session } })
})

export const publicProcedure = t.procedure
export const protectedProcedure = t.procedure.use(requireAuth)
export const managerProcedure = t.procedure.use(requireRole('manager'))
export const adminProcedure = t.procedure.use(requireRole('admin'))
export const orgProcedure = t.procedure.use(requireActiveOrg)
export const twoFactorProcedure = t.procedure.use(require2FA)
```

## 3. Uso nos routers

```ts
import { router, protectedProcedure, adminProcedure, orgProcedure } from '../trpc'
import { z } from 'zod'

export const userRouter = router({
  // Público — sem proteção
  publicProfile: publicProcedure
    .input(z.object({ id: z.string().uuid().describe('User ID') }))
    .query(async ({ input }) => { /* payload mínimo */ }),

  // Qualquer autenticado — ctx.user garantido
  me: protectedProcedure.query(async ({ ctx }) => {
    return { user: ctx.user }
  }),

  // Admin only
  listAll: adminProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100) }))
    .query(async ({ input, ctx }) => { /* ... */ }),

  // Org-scoped — ctx.organization.id garantido
  createProduct: orgProcedure
    .input(z.object({
      name: z.string().min(1).max(100).describe('Nome do produto'),
      priceInCents: z.number().int().positive().describe('Preço em centavos'),
    }))
    .mutation(async ({ input, ctx }) => {
      // ctx.organization.id vem da sessão — nunca aceitar no input
      const useCase = makeCreateProductUseCase()
      return useCase.execute({
        organizationId: ctx.organization.id,
        userId: ctx.user.id,
        ...input,
      })
    }),
})
```

## 4. Códigos de erro

| Cenário | Code | Status HTTP |
|---|---|---|
| Sem session | `UNAUTHORIZED` | 401 |
| Role insuficiente | `FORBIDDEN` | 403 |
| Sem `activeOrganizationId` | `BAD_REQUEST` | 400 |
| `twoFactorEnabled` false em rota sensível | `FORBIDDEN` | 403 (msg `2FA_REQUIRED`) |

Cliente trata via `query.error.data?.code` ou `error.data?.httpStatus`.

## 5. Hierarquia de roles

```
admin  (nível 2) → acessa tudo
manager (nível 1) → acessa manager + user
user   (nível 0) → acessa apenas user
```

`protectedProcedure` aceita qualquer autenticado (equivalente a `auth: true`).
`managerProcedure` aceita manager + admin.
`adminProcedure` só admin.

## 6. Regras

- Procedures protegidas **não** recebem `userId`/`organizationId` no input do client — vêm do contexto
- Use cases recebem IDs como argumentos normais — **não** importam `auth`/`session`
- Cada novo `DomainError` lançado deve mapear para `TRPCError` (via `errorFormatter` ou no próprio handler)
- `protectedProcedure` vs `t.procedure.use(...)` — exportar variantes no `trpc.ts`, não criar inline em routers

## 7. Test pattern com auth

Em testes, passar user/session direto pro `createContextInner`:

```ts
test('me requires auth', async () => {
  const ctx = await createContextInner({ user: null, session: null })
  const caller = createCaller(ctx)
  await expect(caller.user.me()).rejects.toMatchObject({
    code: 'UNAUTHORIZED',
  })
})

test('me returns current user', async () => {
  const ctx = await createContextInner({
    user: { id: 'u1', email: 'a@b.c', role: 'user' } as any,
    session: { id: 's1', userId: 'u1' } as any,
  })
  const caller = createCaller(ctx)
  const { user } = await caller.user.me()
  expect(user.id).toBe('u1')
})
```

Para procedures `org`, passar `session.activeOrganizationId`. Para `2fa`, `user.twoFactorEnabled: true`.
