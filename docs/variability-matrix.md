# Variability Matrix — `create-next-trpc` CLI

> Contrato para a futura CLI `bunx create-next-trpc@latest`. Mapeia o que cada feature opcional adiciona/altera no template base.
>
> **Status**: documento de design. CLI ainda não existe.

## Convenções

- Features atômicas são unidades indivisíveis (ex: `passkey`, `oauth-google`).
- **Combos** são composições de features atômicas, expostas no prompt do CLI.
- Add-ons (`2fa`, `organization`) são ortogonais aos combos de login.
- Patches descritos como `arquivo:anchor → operação` para serem reproduzíveis por codemod.
- **Schemas Drizzle dos plugins NÃO ficam neste doc.** São gerados via `bun run db-sync-auth-schema` (skill [[sync-auth-schema]]). Source canônico: `@better-auth/cli generate`.
- Apenas snippets de patches em arquivos owned (`auth.ts`, `auth-client.ts`, `env.ts`, `login.tsx`, etc.) ficam aqui.

---

## 1. Base — sempre presente

### 1.1 Stack

Next.js 15 (pages router), tRPC v11, Drizzle ORM, PostgreSQL, Zod v4, Vitest, Biome, Tailwind v3, shadcn/ui, next-themes, BetterAuth (core + `admin()`).

### 1.2 Dependências base

```jsonc
"dependencies": {
  "@radix-ui/react-avatar": "^1.1.12",
  "@radix-ui/react-dropdown-menu": "^2.1.17",
  "@radix-ui/react-label": "^2.1.9",
  "@radix-ui/react-slot": "^1.2.5",
  "@tanstack/react-query": "^5.80.3",
  "@trpc/client": "canary",
  "@trpc/next": "canary",
  "@trpc/react-query": "canary",
  "@trpc/server": "canary",
  "better-auth": "^1.6.15",
  "class-variance-authority": "^0.7.1",
  "clsx": "^2.0.0",
  "drizzle-orm": "^0.45.2",
  "lucide-react": "^1.17.0",
  "next": "^15.3.8",
  "next-themes": "^0.4.6",
  "postgres": "^3.4.9",
  "react": "^19.1.0",
  "react-dom": "^19.1.0",
  "superjson": "^1.12.4",
  "tailwind-merge": "^3.6.0",
  "tailwindcss-animate": "^1.0.7",
  "zod": "^4.2.1"
}
```

### 1.3 Env vars base

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/<project>"
NODE_ENV="development"
BETTER_AUTH_SECRET="<openssl rand -base64 32>"
BETTER_AUTH_URL="http://localhost:3000"
APP_URL="http://localhost:3000"
```

`src/server/env.ts`:

```ts
z.object({
  DATABASE_URL: z.url(),
  NODE_ENV: z.enum(['development', 'test', 'production']),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.url(),
  APP_URL: z.url(),
})
```

### 1.4 Tabelas base

- `users` (com `role`, `banned`, `banReason`, `banExpires` — plugin `admin()`)
- `sessions` (com `impersonatedBy`)
- `accounts`
- `verifications`
- `posts` (entidade de domínio exemplo, com `authorId` FK → users)

### 1.5 `src/auth.ts` base

```ts
database: drizzleAdapter(db, {
  provider: 'pg',
  usePlural: true,
  schema,           // ← passar explicit. db._.fullSchema falha com plugins externos (ex: passkey)
}),
plugins: [openAPI(), admin()],
emailAndPassword: { enabled: true },
```

> ⚠️ Passar `schema` (importado como `* as schema from '~/database/schema'`) é **obrigatório** quando há plugins externos (passkey, etc). Sem isso, adapter procura em `db._.fullSchema` que não inclui tabelas indexadas pelo plugin → `BetterAuthError: model "X" not found in schema`.

### 1.6 `src/lib/auth-client.ts` base

```ts
plugins: [adminClient()],
```

### 1.7 `src/server/trpc.ts` exports

Sempre exportadas (sem remoção condicional): `publicProcedure`, `protectedProcedure`, `managerProcedure`, `adminProcedure`, `orgProcedure`, `twoFactorProcedure`.

> CLI **não remove** exports. Sem a feature, procedure só falha em runtime quando usada.

---

## 2. UX da CLI — Combos + Add-ons

### 2.1 Login combos (escolher 1)

| Combo | Features atômicas ativadas |
|---|---|
| `email` | `email-password` |
| `social` | `email-password` + sub-set de `oauth-*` (via sub-prompt) |
| `passwordless` | `magic-link` + `passkey` |
| `all` | `email-password` + todos `oauth-*` selecionados + `magic-link` + `passkey` |

### 2.2 Sub-prompt OAuth providers

Aparece se combo ∈ {`social`, `all`}:

```
Which OAuth providers? (space to toggle)
[x] Google
[x] GitHub
[ ] Discord
[ ] Apple
```

Cada checked ativa feature atômica `oauth-<provider>`.

### 2.3 Add-ons (toggles independentes, qualquer combo)

```
Add 2FA support? [y/N]                  → ativa feature `2fa`
Add multi-tenant (organization)? [y/N]  → ativa feature `organization`
```

---

## 3. Features atômicas — detalhes

### 3.1 `email-password`

Já presente na base. Nada a fazer.

---

### 3.2 `magic-link`

Login passwordless via email.

#### Arquivos novos

- `src/lib/email.ts` (compartilhado — só criar se ainda não existir)

#### Patches

**`src/auth.ts`**
- Imports:
  ```ts
  import { admin, magicLink, openAPI } from 'better-auth/plugins'
  import { FROM_EMAIL, resend } from '~/lib/email'
  ```
- `plugins: [...]` → append:
  ```ts
  magicLink({
    sendMagicLink: async ({ email, url }) => {
      await resend.emails.send({
        from: FROM_EMAIL,
        to: email,
        subject: 'Sign in',
        html: `<a href="${url}">Click here to sign in</a>`,
      })
    },
  })
  ```

**`src/lib/auth-client.ts`**
```ts
import { adminClient, magicLinkClient } from 'better-auth/client/plugins'
// ...
plugins: [adminClient(), magicLinkClient()],
```

**`src/pages/login.tsx`**
- Adicionar UI alternativa "Sign in with magic link" → `signIn.magicLink({ email })`.

#### Deps

```bash
bun add resend
```

#### Env vars

```env
RESEND_API_KEY=re_xxxxxxxxxxxxxxxx
```
`src/server/env.ts`: `RESEND_API_KEY: z.string().min(1)`.

#### Migrations

Nenhuma (usa tabela `verifications`).

---

### 3.3 `passkey`

WebAuthn / biometria. Sem senha.

#### Arquivos novos

- `src/database/schema/passkeys.ts`:
  ```ts
  import {
    boolean,
    index,
    integer,
    pgTable,
    text,
    timestamp,
    uuid,
  } from 'drizzle-orm/pg-core'
  import { users } from './users'

  export const passkeys = pgTable(
    'passkeys',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      name: text('name'),
      publicKey: text('public_key').notNull(),
      userId: uuid('user_id')
        .notNull()
        .references(() => users.id, { onDelete: 'cascade' }),
      credentialID: text('credential_id').notNull().unique(),
      counter: integer('counter').notNull(),
      deviceType: text('device_type').notNull(),
      backedUp: boolean('backed_up').notNull(),
      transports: text('transports'),
      aaguid: text('aaguid'),
      createdAt: timestamp('created_at').defaultNow().notNull(),
    },
    (table) => [index('passkeys_user_id_idx').on(table.userId)],
  )

  export type Passkey = typeof passkeys.$inferSelect
  export type NewPasskey = typeof passkeys.$inferInsert
  ```

  > ⚠️ Field `credentialID` (capital ID), `counter` (integer), `backedUp` (boolean) — fonte: `node_modules/@better-auth/passkey/dist/index.mjs` schema canônico. Não confundir com snippets antigos do plugin-auth (Elysia) que tinham `credentialId`/text.

#### Patches

**`src/auth.ts`**
- Imports:
  ```ts
  import { passkey } from '@better-auth/passkey'
  ```
- `plugins: [...]` → append:
  ```ts
  passkey({
    rpID: new URL(env.APP_URL).hostname,
    rpName: 'My App',
    origin: env.APP_URL,
  })
  ```
  > Em dev (localhost), `rpID` vira `'localhost'`. Em prod, hostname do APP_URL.

**`src/database/schema/index.ts`**
```ts
export * from './passkeys'
```

**`src/lib/auth-client.ts`**
```ts
import { passkeyClient } from '@better-auth/passkey/client'
// ...
plugins: [adminClient(), passkeyClient()],
```

**`src/pages/login.tsx` / `signup.tsx`**
- Botão "Continue with passkey" em `/login` → `authClient.signIn.passkey()` (só funciona se usuário JÁ tem passkey registrado)

**Registro de passkey** (passo separado, exige sessão ativa):
- `src/components/user-menu.tsx` (ou página de profile): item "Register passkey" → `authClient.passkey.addPasskey({ name })`
- ⚠️ Sem isso, usuário nunca consegue logar via passkey. Primeiro login precisa ser por outro método (magic link no combo `passwordless`).

#### Deps

```bash
bun add @better-auth/passkey
```
> ⚠️ `passkey` é **pacote separado**, não vem em `better-auth` core.

#### Env vars

Nenhuma.

#### Migrations

1 tabela nova (`passkeys`).

---

### 3.4 OAuth providers

Cada provider é uma feature atômica. Compartilham um único `socialProviders: {...}` em `src/auth.ts`.

#### Patches comuns

**`src/auth.ts`**
- Adicionar key `socialProviders` no objeto `betterAuth({...})` (depois de `emailAndPassword`):
  ```ts
  socialProviders: {
    // entries de cada provider selecionado
  },
  ```

**`src/pages/login.tsx` / `signup.tsx`**
- Botões "Continue with X" → `signIn.social({ provider: '<name>' })`.

**Callback URLs** (CLI imprime pós-install):
```
Register callback URLs in provider console:
- <provider>: http://localhost:3000/api/auth/callback/<provider>
```

#### 3.4.1 `oauth-google`

`src/auth.ts` (entry):
```ts
google: {
  clientId: env.GOOGLE_CLIENT_ID,
  clientSecret: env.GOOGLE_CLIENT_SECRET,
},
```

`src/server/env.ts`:
```ts
GOOGLE_CLIENT_ID: z.string().min(1),
GOOGLE_CLIENT_SECRET: z.string().min(1),
```

`.env.example`:
```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

#### 3.4.2 `oauth-github`

```ts
github: {
  clientId: env.GITHUB_CLIENT_ID,
  clientSecret: env.GITHUB_CLIENT_SECRET,
},
```

```ts
GITHUB_CLIENT_ID: z.string().min(1),
GITHUB_CLIENT_SECRET: z.string().min(1),
```

```env
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
```

#### 3.4.3 `oauth-discord`

```ts
discord: {
  clientId: env.DISCORD_CLIENT_ID,
  clientSecret: env.DISCORD_CLIENT_SECRET,
},
```

```ts
DISCORD_CLIENT_ID: z.string().min(1),
DISCORD_CLIENT_SECRET: z.string().min(1),
```

```env
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
```

#### 3.4.4 `oauth-apple`

Mais complexo — exige JWT client secret gerado dinamicamente. CLI deve adicionar helper `src/lib/apple-client-secret.ts`.

`src/auth.ts` (entry):
```ts
apple: {
  clientId: env.APPLE_CLIENT_ID,
  clientSecret: await generateAppleClientSecret(
    env.APPLE_CLIENT_ID,
    env.APPLE_TEAM_ID,
    env.APPLE_KEY_ID,
    env.APPLE_PRIVATE_KEY,
  ),
  appBundleIdentifier: env.APPLE_APP_BUNDLE_IDENTIFIER,
},
```

`src/auth.ts` (trustedOrigins) → append `'https://appleid.apple.com'`.

`src/server/env.ts`:
```ts
APPLE_CLIENT_ID: z.string().min(1),
APPLE_TEAM_ID: z.string().min(1),
APPLE_KEY_ID: z.string().min(1),
APPLE_PRIVATE_KEY: z.string().min(1),
APPLE_APP_BUNDLE_IDENTIFIER: z.string().min(1),
```

```env
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=
APPLE_APP_BUNDLE_IDENTIFIER=
```

> ⚠️ Apple é o mais chato dos providers — recomendar usuário ler https://www.better-auth.com/docs/authentication/apple antes.

---

### 3.5 `2fa` (add-on)

TOTP 6 dígitos + backup codes.

#### Arquivos novos

- `src/database/schema/two-factors.ts`
- `src/pages/two-factor.tsx`

#### Patches

**`src/auth.ts`**
- Imports:
  ```ts
  import { admin, openAPI, twoFactor } from 'better-auth/plugins'
  ```
- `plugins: [...]` → append:
  ```ts
  twoFactor({
    issuer: 'My App',
  })
  ```

**`src/database/schema/users.ts`**
- Coluna `twoFactorEnabled` **já existe** na base (skill `auth-schemas` deixou pre-baked). CLI deve detectar e pular.

**`src/database/schema/index.ts`**
```ts
export * from './two-factors'
```

**`src/lib/auth-client.ts`**
```ts
import { adminClient, twoFactorClient } from 'better-auth/client/plugins'
// ...
plugins: [
  adminClient(),
  twoFactorClient({ twoFactorPage: '/two-factor' }),
],
```

#### Deps / Env vars

Nenhuma.

#### Migrations

1 tabela nova (`two_factors`).

---

### 3.6 `organization` (add-on)

Multi-tenant: orgs, members, invites.

#### Arquivos novos

- `src/database/schema/organizations.ts`
- `src/database/schema/members.ts`
- `src/database/schema/invitations.ts`
- `src/lib/email.ts` (compartilhado — só criar se ainda não existir)

#### Patches

**`src/auth.ts`**
- Imports:
  ```ts
  import { admin, openAPI, organization } from 'better-auth/plugins'
  import { FROM_EMAIL, resend } from '~/lib/email'
  ```
- `plugins: [...]` → append:
  ```ts
  organization({
    async sendInvitationEmail(data) {
      const inviteLink = `${env.APP_URL}/invite/${data.id}`
      await resend.emails.send({
        from: FROM_EMAIL,
        to: data.email,
        subject: `You were invited to ${data.organization.name}`,
        html: `<p>Join <strong>${data.organization.name}</strong>: <a href="${inviteLink}">Accept</a></p>`,
      })
    },
  })
  ```

**`src/database/schema/sessions.ts`**
- Append column:
  ```ts
  activeOrganizationId: uuid('active_organization_id'),
  ```

**`src/database/schema/index.ts`**
```ts
export * from './invitations'
export * from './members'
export * from './organizations'
```

**`src/lib/auth-client.ts`**
```ts
import { adminClient, organizationClient } from 'better-auth/client/plugins'
// ...
plugins: [adminClient(), organizationClient()],
```

#### Deps

```bash
bun add resend
```

#### Env vars

```env
RESEND_API_KEY=re_xxxxxxxxxxxxxxxx
```
`src/server/env.ts`: `RESEND_API_KEY: z.string().min(1)`.

#### Conteúdo de `src/lib/email.ts`

```ts
import { Resend } from 'resend'
import { env } from '~/server/env'

export const resend = new Resend(env.RESEND_API_KEY)
export const FROM_EMAIL = 'onboarding@resend.dev'
```

#### Migrations

3 tabelas (`organizations`, `members`, `invitations`) + coluna `active_organization_id` em `sessions`.

---

## 4. Dependências e dedup

### 4.1 Email infra (resend + lib/email.ts)

```pseudo
needsEmail = features.includes('magic-link') || features.includes('organization')
if (needsEmail) {
  if (!deps.has('resend')) installs.add('resend')
  if (!envVars.has('RESEND_API_KEY')) envVars.add('RESEND_API_KEY')
  if (!files.has('src/lib/email.ts')) files.copy('src/lib/email.ts')
}
```

### 4.2 socialProviders compartilhado

```pseudo
oauthProviders = features.filter(f => f.startsWith('oauth-'))
if (oauthProviders.length > 0) {
  authTs.addKey('socialProviders', {})
  for (provider of oauthProviders) {
    authTs.socialProviders.addEntry(providerSnippet[provider])
    envSchema.append(envVarsFor[provider])
    envExample.append(envExampleFor[provider])
  }
  if (oauthProviders.includes('apple')) {
    authTs.trustedOrigins.append("'https://appleid.apple.com'")
    files.copy('src/lib/apple-client-secret.ts')
  }
}
```

### 4.3 Coluna `twoFactorEnabled` em users

Já existe na base. CLI **não** patcha — apenas verifica e segue.

### 4.4 Combos sem `email-password`

Combo `passwordless` (`magic-link` + `passkey`) **remove** `emailAndPassword: { enabled: true }` do `src/auth.ts`. Signup precisa ser via magic-link inicial ou passkey direto.

```pseudo
hasPassword = features.includes('email-password')
if (!hasPassword) {
  authTs.removeKey('emailAndPassword')
  loginTs.removeEmailPasswordForm()
}
```

### 4.5 Conflitos

Nenhum. Todas as features coexistem.

---

## 5. Anchors de patch — consolidado

| Arquivo | Anchor | Operação | Features que tocam |
|---|---|---|---|
| `src/auth.ts` | top imports | append import line | magic-link, passkey, 2fa, organization |
| `src/auth.ts` | `plugins: [openAPI(), admin()]` | append plugin call | magic-link, passkey, 2fa, organization |
| `src/auth.ts` | `betterAuth({...})` | adicionar/expandir key `socialProviders` | oauth-* |
| `src/auth.ts` | `trustedOrigins` array | append origin | oauth-apple |
| `src/auth.ts` | `emailAndPassword` key | remove key | combo `passwordless` puro |
| `src/server/env.ts` | `z.object({...})` | adicionar keys | magic-link/organization (RESEND), oauth-* (provider vars) |
| `src/database/schema/index.ts` | EOF | append `export * from './X'` | passkey, 2fa, organization (3 exports) |
| `src/database/schema/users.ts` | columns | ⚠️ pular se `twoFactorEnabled` já existe | 2fa |
| `src/database/schema/sessions.ts` | columns | append `activeOrganizationId` | organization |
| `src/lib/auth-client.ts` | imports | append client plugin imports | magic-link, passkey, 2fa, organization |
| `src/lib/auth-client.ts` | `plugins: [adminClient()]` | append elements | magic-link, passkey, 2fa, organization |
| `.env.example` | EOF | append vars | magic-link/organization (RESEND), oauth-* |
| `src/pages/login.tsx` | UI section | adicionar UI por método | magic-link, passkey, oauth-* |
| `src/pages/signup.tsx` | UI section | adicionar UI por método | passkey, oauth-* |
| `src/lib/email.ts` | (arquivo novo) | criar | magic-link OR organization |
| `src/lib/apple-client-secret.ts` | (arquivo novo) | criar helper JWT | oauth-apple |
| `src/pages/two-factor.tsx` | (arquivo novo) | criar página TOTP | 2fa |

---

## 6. Validação manual

> **Implementado + validado em runtime.** O template foi extraído em `template/base/` + `template/extras/` com um materializador (`scripts/materialize.ts`) e um harness de matriz (`scripts/test-combos.ts`, `pnpm test-combos`). Ver [[plano-extracao-cli]] e [[extras-contract]]. Correções de design encontradas na extração estão em §0.2 do plano (destaques: `resend`/`@better-auth/i18n` são **base**, não features; UI feature-specific é **componentizada**).

**Isolamento de teste:** banco DEDICADO por combo (`next_trpc_test_<id>`), selecionado por `NODE_ENV=test` via `.env.test`; guard fail-closed recusa rodar fora de `*_test`; `resetDb()` (TRUNCATE CASCADE) entre testes. Dados de dev nunca são tocados.

Gate por combo (`pnpm test-combos`): materializar → `pnpm install` → `pnpm db-test-setup` (cria DB + `drizzle-kit push`) → `typecheck` → `test-unit` (Vitest, `createCaller`) → `test-e2e` (Playwright).

1. `pnpm typecheck` ✅ (6/6 combos)
2. `pnpm test-unit` ✅ (6/6 — auth router, middlewares `2fa`/`org`, flags OAuth, apple-client-secret)
3. `pnpm db-test-setup` (`drizzle-kit push`) ✅ (6/6)
4. `pnpm test-e2e` ✅ (6/6 — e2e real: signup→verify→login→settings→logout, forgot/reset, 2FA TOTP, magic-link; smoke: passkey/OAuth)

Cobertura (matriz completa verde, validado 2026-06-24):

- [x] Base / Combo `email` (= base, no-op) — typecheck + unit + e2e ✅
- [x] Combo `social` + Google + GitHub — ✅
- [x] Combo `passwordless` (magic-link + passkey; `emailAndPassword` removido; flows de senha skipados) — ✅
- [x] Combo `all` + todos OAuth (google, github, discord, apple) — ✅
- [x] Combo `email` + add-on `2fa` — ✅
- [x] Combo `social` + add-ons `2fa` + `organization` (full house) — ✅
- [x] Invariante: `all` + `2fa` ≡ oráculo `src/` (paridade funcional de plugins/providers) ✅

> **Gaps de teste documentados:** passkey é só smoke de UI (WebAuthn real exigiria virtual authenticator); OAuth é smoke + integração de flags (sem round-trip real ao provider); `setPassword` (sucesso) e org ponta-a-ponta cobertos parcialmente (sem router de org ainda).
>
> **Falta antes do npm:** a CLI (`cli/`, doc §7.2-7.4).

---

## 7. Próximos passos (fora deste doc)

1. **Setup monorepo**:
   ```
   create-next-trpc/
   ├── cli/                  ← código do scaffolder
   ├── template/
   │   ├── base/             ← projeto atual movido aqui
   │   └── extras/
   │       ├── magic-link/
   │       ├── passkey/
   │       ├── oauth-google/
   │       ├── oauth-github/
   │       ├── oauth-discord/
   │       ├── oauth-apple/
   │       ├── 2fa/
   │       └── organization/
   └── README.md
   ```

   Cada `extras/<feature>/` contém:
   - `files/` — arquivos novos a copiar (paths preservados)
   - `patches.json` — operações de patch declarativas (`{file, anchor, op: 'append'|'insert'|'remove', content}`)
   - `deps.json` — `{dependencies: [...], envVars: {...}}`

2. **Implementar CLI** (`cli/`):
   - Prompts via `@clack/prompts`: nome do projeto, combo, sub-prompt OAuth, add-ons
   - Resolver dependências (dedup `resend`/`email.ts`)
   - Copiar `template/base/` → destino
   - Aplicar patches de cada `extras/<feature>/`
   - Substituir `<project-name>` em `package.json`, `DATABASE_URL`, etc.
   - `bun install`
   - Imprimir próximos passos (callback URLs, gerar BETTER_AUTH_SECRET, etc.)

3. **Publicar** como `create-next-trpc` no npm (entry: `cli/dist/index.js`, bin: `create-next-trpc`).

4. **Smoke test** GitHub Actions: matriz combo × add-ons valida que `bunx create-next-trpc@latest --combo=X --addons=Y` builda.

---

## Apêndice — Referências

- BetterAuth Google: https://www.better-auth.com/docs/authentication/google
- BetterAuth GitHub: https://www.better-auth.com/docs/authentication/github
- BetterAuth Discord: https://www.better-auth.com/docs/authentication/discord
- BetterAuth Apple: https://www.better-auth.com/docs/authentication/apple
- BetterAuth Two Factor: https://www.better-auth.com/docs/plugins/2fa
- BetterAuth Organization: https://www.better-auth.com/docs/plugins/organization
- BetterAuth Passkey: https://www.better-auth.com/docs/plugins/passkey
- Skills locais: `.claude/skills/{better-auth-setup,auth-schemas,organization-plugin,roles-authorization,trpc-auth-middleware}.md`
- create-t3-app (referência arquitetural): https://create.t3.gg
