# Convenções do Projeto

Stack: Next.js (pages router) + tRPC v11 + Drizzle ORM + PostgreSQL + Zod v4 + Vitest + Biome

## 1. Nomenclatura de Arquivos

**Sempre kebab-case.** Sem exceções.

```
✅ src/pages/user/[id].tsx
✅ src/server/routers/user.ts
✅ src/database/schema/users.ts
✅ src/components/default-layout.tsx

❌ src/components/DefaultLayout.tsx
❌ src/server/routers/User.ts
```

## 2. TDD no Backend

**Todo router tRPC deve ter um arquivo de teste co-localizado.** O teste usa `createCaller` — sem mocks de DB.

```
src/server/routers/
  user.ts        ← implementação
  user.test.ts   ← teste obrigatório
```

Padrão de teste:

```ts
import type { inferProcedureInput } from '@trpc/server'
import { createContextInner } from '../context'
import type { AppRouter } from './_app'
import { createCaller } from './_app'

test('add and get user', async () => {
  const ctx = await createContextInner({})
  const caller = createCaller(ctx)

  const input: inferProcedureInput<AppRouter['user']['add']> = {
    name: 'test user',
    email: 'test@example.com',
  }

  const user = await caller.user.add(input)
  const byId = await caller.user.byId({ id: user.id })

  expect(byId).toMatchObject(input)
})
```

## 3. React Query via tRPC

**Nunca `fetch` direto.** Sempre via hooks tRPC.

```tsx
✅ const query = trpc.user.list.useInfiniteQuery({ limit: 10 }, { getNextPageParam: (p) => p.nextCursor })
✅ const query = trpc.user.byId.useQuery({ id })
✅ const mutation = trpc.user.add.useMutation({ onSuccess: () => utils.user.list.invalidate() })

❌ fetch('/api/users')
❌ axios.get('/api/users')
```

## 4. Zod Maximizado

Schemas devem ser descritivos. Use `.describe()`, constraints e refinements sempre que couber.

```ts
✅ z.object({
  name: z.string().min(1).max(100).describe('Nome completo do usuário'),
  email: z.string().email().describe('Email único'),
  age: z.number().int().min(0).max(150).optional(),
  role: z.enum(['admin', 'user']).default('user'),
})

❌ z.object({
  name: z.string(),
  email: z.string(),
})
```

Em procedures, o schema de input e output deve ser explícito:

```ts
export const userRouter = router({
  add: publicProcedure
    .input(z.object({
      name: z.string().min(1).max(100).describe('Nome do usuário'),
      email: z.string().email().describe('Email único do usuário'),
    }))
    .mutation(async ({ input }) => { ... }),
})
```

## 5. Props de Componentes

**Props de componentes React: `interface`.** Tipos derivados de Zod ou inferência tRPC: `type`.

```tsx
✅ interface UserCardProps {
  userId: string
  showEmail?: boolean
}
export function UserCard({ userId, showEmail }: UserCardProps) { ... }

✅ type UserOutput = RouterOutput['user']['byId']  // inferência — type está correto

❌ type UserCardProps = { userId: string }  // props de componente — use interface
```

## 6. Schema Drizzle

Uma entidade por arquivo. Coluna snake_case no DB, camelCase no TypeScript (configurado via `casing: 'snake_case'`).

```ts
// src/database/schema/users.ts
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
```

Sempre exportar `$inferSelect` e `$inferInsert` como tipos nomeados. Adicionar ao barrel `src/database/schema/index.ts`.

## 7. Estrutura de Routers tRPC

```ts
// src/server/routers/user.ts
import { router, publicProcedure } from '../trpc'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { db } from '~/database/client'
import { users } from '~/database/schema'
import { eq, desc } from 'drizzle-orm'

export const userRouter = router({
  list: publicProcedure
    .input(z.object({
      limit: z.number().int().min(1).max(100).nullish().describe('Número de itens por página'),
      cursor: z.string().uuid().nullish().describe('Cursor de paginação'),
    }))
    .query(async ({ input }) => { ... }),

  byId: publicProcedure
    .input(z.object({ id: z.string().uuid().describe('ID do usuário') }))
    .query(async ({ input }) => { ... }),

  add: publicProcedure
    .input(z.object({ ... }))
    .mutation(async ({ input }) => { ... }),
})
```

Após criar o router, adicioná-lo em `src/server/routers/_app.ts`.

## 8. UI — shadcn/ui

**Preferência obrigatória:** antes de criar qualquer componente de UI (button, input, dialog, form, card, table, dropdown, toast, etc.), verificar se já existe em [shadcn/ui](https://ui.shadcn.com/docs/components). Sempre usar o componente do shadcn quando disponível.

```bash
bunx shadcn@latest add <component>  # adiciona componente ao projeto
```

Componentes do shadcn ficam em `src/components/ui/` (kebab-case nos arquivos, exports PascalCase). Composições específicas do projeto ficam em `src/components/` (ex: `login-form.tsx` que usa `Button`, `Input`, `Label` do shadcn).

```tsx
✅ // Usar shadcn
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
<Button variant="default" size="sm">Login</Button>

❌ // Criar do zero quando shadcn tem
<button className="bg-blue-500 px-4 py-2 rounded">Login</button>
```

Regras:

- Componentes shadcn: nunca editar diretamente (`src/components/ui/*`). Para customizar, criar wrapper em `src/components/`
- Ícones: usar `lucide-react` (default do shadcn)
- Formulários: combinar `react-hook-form` + `zod` + shadcn `Form`
- Helper `cn()` em `src/lib/utils.ts` para merge de classes Tailwind

## 9. Autenticação (BetterAuth)

Quando o projeto tem auth configurado (ver `/setup-auth`), seguir:

```ts
✅ // Procedure protegida — ctx.user garantido pelo middleware
me: protectedProcedure.query(async ({ ctx }) => ({ user: ctx.user }))

✅ // Admin only
listAll: adminProcedure.query(async ({ ctx }) => { ... })

✅ // Multi-tenant — ctx.organization.id da sessão, nunca do input
createProduct: orgProcedure
  .input(z.object({ name: z.string().min(1).max(100) }))
  .mutation(async ({ input, ctx }) => useCase.execute({
    organizationId: ctx.organization.id,
    ...input,
  }))

❌ // Procedure pública que deveria ser protegida
listUsers: publicProcedure.query(...)

❌ // organizationId vindo do input em vez do contexto
createProduct: protectedProcedure
  .input(z.object({ organizationId: z.string(), ... }))

❌ // Use case importando auth
import { auth } from '~/auth'
```

Procedures disponíveis (ver skill `trpc-auth-middleware`):

| Procedure | Quando |
|---|---|
| `publicProcedure` | Acesso anônimo, payload mínimo |
| `protectedProcedure` | Qualquer autenticado |
| `managerProcedure` | Manager + admin (role global) |
| `adminProcedure` | Apenas admin (role global) |
| `orgProcedure` | Multi-tenant — injeta `ctx.organization.id` |
| `twoFactorProcedure` | Sensível — exige `twoFactorEnabled` |

Regras chave:

- Session sempre via `ctx.session` / `ctx.user` — nunca recarregar via `auth.api.getSession` no handler
- Use cases **não** importam `~/auth` / `session` — recebem `userId`/`organizationId` como input
- Schemas auth em `src/database/schema/` kebab-case (`users.ts`, `sessions.ts`, `two-factors.ts`)
- Env vars (`BETTER_AUTH_SECRET`, `APP_URL`, etc.) validadas em `src/server/env.ts` com Zod
- Procedures públicas seguem data minimization (sem `userId`/`inviterId`/`organizationId` no payload)

## 10. i18n — pt-BR

Sistema 100% em pt-BR no momento. Sem `next-intl` / arquivos JSON — strings hardcoded.

```tsx
✅ // UI strings em pt-BR
<Button>Entrar</Button>
<CardTitle>Criar conta</CardTitle>

✅ // Erros BetterAuth via mapAuthError
import { mapAuthError } from '~/lib/auth-errors'
if (signInError) setError(mapAuthError(signInError))

✅ // Zod messages traduzidos automaticamente via customError global
import '~/lib/zod-config' // side-effect import em _app.tsx + server/trpc.ts

✅ // TRPCError messages em pt-BR
throw new TRPCError({ code: 'NOT_FOUND', message: 'Post não encontrado' })

❌ // Strings UI em inglês
<Button>Sign in</Button>

❌ // Usar error.message direto sem mapAuthError
setError(error.message)
```

Regras:

- **Strings UI** (labels, titles, buttons, descriptions, placeholders): sempre pt-BR
- **`mapAuthError(error)`** em `src/lib/auth-errors.ts` traduz `BASE_ERROR_CODES` do BetterAuth — usar em todos call sites de `signIn`/`signUp`/`authClient.*` que tratam erro
- **Zod**: `src/lib/zod-config.ts` configura `z.config({ customError })` globalmente — apenas importar uma vez no client (`_app.tsx`) e server (`server/trpc.ts`)
- **TRPCError**: messages em pt-BR diretamente nos routers
- **`.describe()`** dos Zod schemas: pt-BR (já é padrão neste projeto)
- **Datas**: `toLocaleDateString('pt-BR', ...)` em vez de `'en-US'`
- **Logs servidor / console**: mantém EN (padrão indústria — devs/operadores consomem)
- **Identifiers de código**: variáveis, funções, tipos sempre EN (regra global do projeto)
- **Comentários no código**: EN (regra global)

## Scripts úteis

```bash
pnpm test-unit        # vitest
pnpm db-migrate-dev   # drizzle-kit push (dev)
pnpm db-seed          # seed
pnpm lint             # biome check
```
