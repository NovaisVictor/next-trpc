---
description: Gerar procedure tRPC protegida + test TDD. Formato $ARGUMENTS - `{router}.{procedureName} {scope}`
---

`scope` controla o tipo de proteção:

- omitido / `auth` → `protectedProcedure` (qualquer autenticado)
- `manager` → `managerProcedure` (manager + admin)
- `admin` → `adminProcedure` (apenas admin)
- `org` → `orgProcedure` (multi-tenant, injeta `ctx.organization`)
- `2fa` → `twoFactorProcedure` (rota sensível, exige 2FA setup)

## Exemplos

- `user.me` → `protectedProcedure`
- `admin.listAllUsers admin` → `adminProcedure`
- `team.listMembers manager` → `managerProcedure`
- `product.create org` → `orgProcedure`
- `passkey.delete 2fa` → `twoFactorProcedure`

## Procedure tRPC

Em `src/server/routers/<router>.ts`:

```ts
import { router, protectedProcedure } from '../trpc' // ou {admin|manager|org|twoFactor}Procedure
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { db } from '~/database/client'

export const <routerName>Router = router({
  <procedureName>: <chosenProcedure>
    .input(
      z.object({
        // Zod maximizado: .describe(), .min(), .max(), .uuid(), etc.
      }),
    )
    .mutation(async ({ input, ctx }) => {
      // ctx.user.id    → sempre presente em protected/admin/manager/org/2fa
      // ctx.organization.id → presente em orgProcedure
      // ctx.session    → session BetterAuth
    }),
})
```

## Test (TDD obrigatório)

`src/server/routers/<router>.test.ts`:

```ts
import type { inferProcedureInput } from '@trpc/server'
import { createContextInner } from '../context'
import type { AppRouter } from './_app'
import { createCaller } from './_app'

test('<procedureName> requires auth', async () => {
  const ctx = await createContextInner({ user: null, session: null })
  const caller = createCaller(ctx)
  await expect(caller.<routerName>.<procedureName>({ /* input */ }))
    .rejects.toThrow(/UNAUTHORIZED/)
})

test('<procedureName> succeeds for authenticated user', async () => {
  const ctx = await createContextInner({
    user: { id: 'test-user-id', role: 'user' },
    session: { id: 'test-session', userId: 'test-user-id', activeOrganizationId: null },
  })
  const caller = createCaller(ctx)
  const result = await caller.<routerName>.<procedureName>({ /* input */ })
  expect(result).toBeDefined()
})
```

Para `adminProcedure` / `managerProcedure`, adicionar test que role insuficiente lança `FORBIDDEN`.
Para `orgProcedure`, test que ausência de `activeOrganizationId` lança erro.

## Regras

- `ctx.user.id` **sempre** vem do contexto — nunca aceitar `userId` no input do client
- `ctx.organization.id` para multi-tenant — nunca aceitar `organizationId` no body
- Use cases recebem IDs via input, não importam `auth`/`session`
- Cada `DomainError` lançado deve mapear para `TRPCError` apropriado

## Próximos passos

1. Preencher Zod schemas com `.describe()` e constraints
2. Adicionar router em `src/server/routers/_app.ts` se for novo
3. Rodar `pnpm test-unit` — deve passar
