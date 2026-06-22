---
description: Configurar BetterAuth num projeto Next.js (pages router) + tRPC + Drizzle existente.
---

## Pré-requisitos

Verificar: Next.js pages router, tRPC v11, Drizzle configurado, `src/server/env.ts`, `src/database/client.ts`.

## Passos

### 1. Instalar dependências

```bash
bun add better-auth
bun add resend                    # opcional — magic link / invites
```

> BetterAuth tem adapter Drizzle embutido em `better-auth/adapters/drizzle` — sem instalar pacote separado.

### 2. Variáveis de ambiente

`.env`:

```env
BETTER_AUTH_SECRET=gerar-com-openssl-rand-base64-32
BETTER_AUTH_URL=http://localhost:3000
APP_URL=http://localhost:3000
RESEND_API_KEY=re_xxxxxxxxxxxxxxxx
```

Em `src/server/env.ts` adicionar ao schema:

```ts
BETTER_AUTH_SECRET: z.string().min(1),
BETTER_AUTH_URL: z.string().url(),
APP_URL: z.string().url(),
RESEND_API_KEY: z.string().min(1).optional(),
```

### 3. Criar src/auth.ts

Seguir skill `better-auth-setup`. Garantir:

- `trustedOrigins` lendo `env.APP_URL` + `http://localhost:3000` + wildcard de preview se houver
- `advanced.defaultCookieAttributes` com `sameSite`/`secure` condicionados a `env.NODE_ENV`
- `database: drizzleAdapter(db, { provider: 'pg', usePlural: true })`

### 4. Schemas Drizzle

Seguir skill `auth-schemas`. Obrigatórios:

- `src/database/schema/users.ts`
- `src/database/schema/sessions.ts`
- `src/database/schema/accounts.ts`
- `src/database/schema/verifications.ts`

Opcionais (conforme plugins): `organizations.ts`, `members.ts`, `invitations.ts`, `passkeys.ts`, `two-factors.ts`.

Atualizar `src/database/schema/index.ts`.

### 5. Aplicar migrations

```bash
bun run db-migrate-dev
```

### 6. Mount do handler BetterAuth (pages router)

Criar `src/pages/api/auth/[...all].ts`:

```ts
import { toNodeHandler } from 'better-auth/node'
import { auth } from '~/auth'

export const config = { api: { bodyParser: false } }

export default toNodeHandler(auth.handler)
```

> `bodyParser: false` é **obrigatório** — BetterAuth precisa ler o stream original.

### 7. Atualizar createContext do tRPC

Seguir skill `trpc-auth-middleware`. Em `src/server/context.ts`, carregar session via `auth.api.getSession({ headers: opts.req.headers })` e expor `{ user, session }`.

### 8. Procedures protegidas

Em `src/server/trpc.ts`, exportar `protectedProcedure`, `adminProcedure`, `managerProcedure`, `orgProcedure`, `twoFactorProcedure`. Ver skill `trpc-auth-middleware`.

### 9. Cliente tRPC com credentials

Em `src/utils/trpc.ts`, garantir `credentials: 'include'` no `httpBatchLink` para cookies de sessão atravessarem.

### 10. Próximos passos

1. Configurar Resend (`src/lib/email.ts`) se usar `magicLink`/`organization`. Ver skill `better-auth-setup`.
2. Testar signup: `POST /api/auth/sign-up/email`
3. Testar login: `POST /api/auth/sign-in/email`
4. Proteger procedures: `protectedProcedure`, `adminProcedure`, etc.
5. Em prod cross-site: confirmar cookies aceitos no browser (DevTools → Application → Cookies).
