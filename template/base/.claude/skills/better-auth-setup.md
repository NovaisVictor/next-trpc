---
description: Configuração e setup do BetterAuth com Next.js (pages router) + tRPC + Drizzle. Use quando precisar configurar autenticação, BetterAuth, login, signup, session, ou inicializar auth num projeto.
---

# BetterAuth — Setup (Next.js + tRPC)

## Dependências

```bash
bun add better-auth
bun add resend       # opcional — magic link, invitation emails
```

BetterAuth tem adapter Drizzle embutido em `better-auth/adapters/drizzle`. Sem pacote separado.

## Arquivo principal: src/auth.ts

```ts
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import {
  admin,
  magicLink,
  openAPI,
  organization,
  twoFactor,
} from 'better-auth/plugins'
import { passkey } from 'better-auth/plugins/passkey'
import { db } from '~/database/client'
import { env } from '~/server/env'
import { FROM_EMAIL, resend } from '~/lib/email'

const APP_NAME = 'My App'

export const auth = betterAuth({
  basePath: '/api/auth',
  database: drizzleAdapter(db, {
    provider: 'pg',
    usePlural: true,
  }),
  trustedOrigins: [
    env.APP_URL,
    'http://localhost:3000',
    // wildcard de preview se houver
  ],
  advanced: {
    database: {
      generateId: false,
    },
    defaultCookieAttributes: {
      sameSite: env.NODE_ENV === 'development' ? 'lax' : 'none',
      secure: env.NODE_ENV !== 'development',
    },
  },
  emailAndPassword: {
    enabled: true,
    // BetterAuth usa scrypt internamente — sem lib extra
  },
  plugins: [
    openAPI(),
    admin(),
    // Habilitar conforme features:
    // organization({ ... }),   // ver skill `organization-plugin`
    // passkey({ rpID: new URL(env.APP_URL).hostname, rpName: APP_NAME, origin: env.APP_URL }),
    // twoFactor({ issuer: APP_NAME }),
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        await resend.emails.send({
          from: FROM_EMAIL,
          to: email,
          subject: `Sign in to ${APP_NAME}`,
          html: `<a href="${url}">Click here to sign in</a>`,
        })
      },
    }),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 dias
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutos
    },
  },
})
```

## Mount do handler (Next.js pages router)

`src/pages/api/auth/[...all].ts`:

```ts
import { toNodeHandler } from 'better-auth/node'
import { auth } from '~/auth'

export const config = { api: { bodyParser: false } }

export default toNodeHandler(auth.handler)
```

- `toNodeHandler` adapta para `req`/`res` Node nativos (pages router).
- `bodyParser: false` é **obrigatório** — BetterAuth precisa do stream original.
- `[...all].ts` captura tudo sob `/api/auth/*`.

> **Não usar** `nextCookies()` plugin — é exclusivo para app router / server actions.

## Plugins disponíveis

| Plugin | Quando usar | Skill |
|---|---|---|
| `openAPI()` | Sempre — expõe spec do auth | — |
| `admin()` | Quando há campo `role` (default `'user'`) | `roles-authorization` |
| `magicLink({ sendMagicLink })` | Login passwordless via email | (este) |
| `organization()` | Multi-tenant (members, invites, owner/admin/member) | `organization-plugin` |
| `passkey({ rpID, rpName, origin })` | WebAuthn / biometria | (este) |
| `twoFactor({ issuer })` | TOTP 6 dígitos + backup codes | (este) |

Quando `passkey()` ou `twoFactor()` ativos, frontend deve forçar setup de 2FA via gate em `_app.tsx` ou layout.

## Regras

- `generateId: false` — IDs gerados pelo Drizzle schema (uuid `defaultRandom()`)
- `usePlural: true` — tabelas no plural (`users`, `sessions`, `accounts`)
- Password hashing: **BetterAuth default (scrypt)** — sem lib extra
- Session com cookie cache pra reduzir consultas
- `openAPI()` expõe schema das rotas de auth

## Cookies cross-site

- **Dev (localhost):** `sameSite: 'lax'` + `secure: false`
- **Prod / preview cross-site:** `sameSite: 'none'` + `secure: true`

Sem isso, login passa em dev mas sessão "some" em prod (cookie rejeitado).

## `trustedOrigins`

Lista obrigatória para BetterAuth aceitar requests:

- `env.APP_URL` (frontend prod)
- `http://localhost:3000` (dev)
- Wildcard de preview se aplicável (ex: `https://app-*.vercel.app`)

Sem isso → `403 INVALID_ORIGIN`. Sempre via env var, nunca hardcoded.

## Cliente tRPC com credentials

Em `src/utils/trpc.ts`, ajustar `httpBatchLink`:

```ts
httpBatchLink({
  url: getBaseUrl() + '/api/trpc',
  transformer,
  fetch(url, options) {
    return fetch(url, { ...options, credentials: 'include' })
  },
})
```

`credentials: 'include'` envia cookies BetterAuth em cada request tRPC. Sem isso, `ctx.session` será sempre `null`.

## Email transacional (Resend)

```bash
bun add resend
```

Adicionar `RESEND_API_KEY` ao `.env` e `src/server/env.ts`:

```ts
RESEND_API_KEY: z.string().min(1),
```

Criar `src/lib/email.ts`:

```ts
import { Resend } from 'resend'
import { env } from '~/server/env'

export const resend = new Resend(env.RESEND_API_KEY)
export const FROM_EMAIL = 'onboarding@resend.dev'
```

Substituir `onboarding@resend.dev` por sender verificado antes de prod.

## Variáveis de ambiente

```env
BETTER_AUTH_SECRET=gerar-com-openssl-rand-base64-32
BETTER_AUTH_URL=http://localhost:3000
APP_URL=http://localhost:3000
RESEND_API_KEY=re_xxxxxxxxxxxxxxxx
```

Em `src/server/env.ts`:

```ts
BETTER_AUTH_SECRET: z.string().min(1),
BETTER_AUTH_URL: z.string().url(),
APP_URL: z.string().url(),
RESEND_API_KEY: z.string().min(1).optional(),
```

## Gerar schemas

Após criar `src/auth.ts`:

```bash
bunx @better-auth/cli generate --config ./src/auth.ts
```

Depois migrar para arquivos separados por tabela em `src/database/schema/` (ver skill `auth-schemas`).

## Troubleshooting

- `403 INVALID_ORIGIN` → falta entrada em `trustedOrigins`
- Login OK mas `ctx.session` é null → falta `credentials: 'include'` no cliente tRPC
- Cookie set em dev mas não em prod → falta `defaultCookieAttributes` com `sameSite: 'none'` + `secure: true`
- `bodyParser is not a function` ou body vazio → falta `export const config = { api: { bodyParser: false } }` no handler
