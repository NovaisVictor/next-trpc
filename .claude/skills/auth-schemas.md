---
description: Schemas Drizzle para tabelas BetterAuth. Use quando precisar entender ou adicionar tabelas de auth ao projeto. Para sincronizar arquivos com o source canônico do plugin, use a skill `sync-auth-schema`.
---

# Auth Schemas — Drizzle (Next.js + tRPC)

> ⚠️ **Não copiar snippets desta skill manualmente.** Para gerar/atualizar schemas de plugins use `bun run db-sync-auth-schema` (ver skill [[sync-auth-schema]]).
>
> Esta skill documenta:
> - Quais tabelas cada plugin BetterAuth adiciona
> - Quais arquivos são "owned" pelo projeto (não sobrescritos pela CLI)
> - Convenções aplicadas pelo split script

## Mapa: plugin → tabelas

| Plugin BetterAuth | Tabelas geradas |
|---|---|
| Core | `users`, `sessions`, `accounts`, `verifications` |
| `admin()` | adiciona colunas `role`, `banned`, `banReason`, `banExpires` em `users` |
| `organization()` | `organizations`, `members`, `invitations` (+ coluna `activeOrganizationId` em `sessions`) |
| `passkey()` (`@better-auth/passkey`) | `passkeys` |
| `twoFactor()` | `two_factors` (+ coluna `twoFactorEnabled` em `users`) |

## Tipos de arquivos no schema

### Plugin tables (gerenciadas pelo script)

Sobrescritas integralmente quando rodar `bun run db-sync-auth-schema`:

- `accounts.ts`
- `verifications.ts`
- `passkeys.ts`
- `two-factors.ts`
- `organizations.ts`
- `members.ts`
- `invitations.ts`

Não editar à mão — qualquer mudança será perdida no próximo sync.

### Owned tables (gerenciadas manualmente)

Script apenas reporta colunas faltantes:

- `users.ts` — projeto pode adicionar campos custom (avatar, plan, etc.)
- `sessions.ts` — campos como `activeOrganizationId` (do plugin org) precisam ser adicionados manualmente

Quando o script reporta:

```
[owned tables]
  ⚠ sessions: missing columns from plugin: activeOrganizationId
```

→ Editar `sessions.ts` e adicionar coluna conforme schema canônico em `node_modules/better-auth/dist/plugins/organization/schema.mjs`.

### Domain tables (não tocadas)

- `posts.ts` (e qualquer entidade de negócio) — fora do escopo da sync

## Convenções do projeto

Aplicadas automaticamente pelo split script. Não escrever manualmente:

### PK
```ts
id: uuid('id').primaryKey().defaultRandom()
```
CLI gera `text("id").primaryKey()` — script converte para uuid + defaultRandom.

### FK
```ts
userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' })
```
CLI gera `text("user_id").references(...)` — script converte para uuid quando há `.references()`.

### Timestamps
```ts
createdAt: timestamp('created_at').defaultNow().notNull()
updatedAt: timestamp('updated_at').defaultNow().$onUpdate(() => new Date()).notNull()
```

### Types exports
```ts
export type Account = typeof accounts.$inferSelect
export type NewAccount = typeof accounts.$inferInsert
```

## Snippets de owned tables (referência)

Estes ficam no projeto e devem ser editados a mão. Snippets aqui são para conferência.

### `src/database/schema/users.ts`

```ts
import { boolean, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  // admin() plugin fields
  role: text('role').default('user').notNull(),
  banned: boolean('banned').default(false),
  banReason: text('ban_reason'),
  banExpires: timestamp('ban_expires'),
  // twoFactor() plugin
  twoFactorEnabled: boolean('two_factor_enabled').default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
```

### `src/database/schema/sessions.ts`

```ts
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './users'

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  token: text('token').notNull().unique(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  impersonatedBy: uuid('impersonated_by').references(() => users.id, {
    onDelete: 'set null',
  }),
  // organization() plugin
  activeOrganizationId: uuid('active_organization_id'),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export type Session = typeof sessions.$inferSelect
export type NewSession = typeof sessions.$inferInsert
```

## Fluxo recomendado de adição de plugin

1. Editar `src/auth.ts`: adicionar plugin ao array `plugins: [...]`
2. Editar `src/lib/auth-client.ts`: adicionar client plugin correspondente
3. `bun add <package>` se plugin externo (ex: `@better-auth/passkey`)
4. Adicionar env vars necessárias em `src/server/env.ts` + `.env`
5. **`bun run db-sync-auth-schema`** — gera/atualiza arquivos de schema
6. Se script reporta drift em owned tables, adicionar colunas manualmente
7. `bun run db-migrate-dev` — aplica ao DB
8. `/verify-auth-schema` — confirma que ficou em sync

## Verificação contínua

`/verify-auth-schema` roda CLI em sandbox temporário e compara campo-a-campo. Útil:
- Antes de commit grande
- Após `bun update`
- Quando começar a falhar `auth.api.X` com erro de schema
