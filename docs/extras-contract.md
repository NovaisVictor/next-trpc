# Contrato do `extras/<feature>/`

> Especificação do formato de cada feature opcional. Consumido pelo materializador (`scripts/materialize.ts`) e seguido ao extrair cada extra (Fase 3 do [[plano-extracao-cli]]).

Cada `template/extras/<feature>/` contém **até** três coisas:

```
extras/<feature>/
  files/            # arquivos novos, copiados como estão (paths relativos ao root do projeto)
  patches.json      # operações sobre arquivos do base (via sentinel ou key)
  deps.json         # dependências, env vars, e instruções pós-install
```

Ausência de qualquer um significa "nada a fazer ali" (ex.: `magic-link` não tem `files/`).

---

## 1. `files/`

Árvore de arquivos cujo path **preserva** a estrutura do projeto. Copiados verbatim para o destino.

```
extras/2fa/files/
  src/pages/two-factor.tsx
  src/components/two-factor-setup-dialog.tsx
  src/database/schema/two-factors.ts
```

Regra: nunca sobrescrever arquivo já existente no destino — se colidir, o materializador **falha** (não silencia). Mescla é só via `patches.json`.

---

## 2. `patches.json`

Lista de operações. Cada operação tem um `op`. Tipos suportados:

### 2.1 `insert-at-sentinel`
Insere `content` imediatamente **antes** da linha do sentinel, preservando a indentação do sentinel.

```json
{
  "op": "insert-at-sentinel",
  "file": "src/auth.ts",
  "sentinel": "@extras:auth-plugins",
  "content": "    twoFactor({ issuer: APP_NAME }),"
}
```

- `sentinel` é o texto após `// ` (sem o prefixo de comentário).
- Múltiplos extras podem inserir no mesmo sentinel; a ordem segue a ordem de resolução das features.
- Se o sentinel não existir no arquivo → **erro fatal** (não assumir).

### 2.2 `remove-key`
Remove uma chave de objeto de um arquivo (usado só pelo combo `passwordless`, doc §4.4).

```json
{ "op": "remove-key", "file": "src/auth.ts", "key": "emailAndPassword" }
```

Implementação: remove a chave e seu valor (objeto/balanced-delimiter) do literal. Idempotente (no-op se ausente).

### 2.3 `append-column`
Adiciona uma coluna ao final do objeto de colunas de um schema Drizzle (usado por `organization` em `sessions.ts`).

```json
{
  "op": "append-column",
  "file": "src/database/schema/sessions.ts",
  "content": "  activeOrganizationId: uuid('active_organization_id'),"
}
```

---

## 3. `deps.json`

```json
{
  "dependencies": { "input-otp": "^1.4.2" },
  "env": {
    "GOOGLE_CLIENT_ID": "z.string().min(1).optional()",
    "GOOGLE_CLIENT_SECRET": "z.string().min(1).optional()"
  },
  "envExample": ["GOOGLE_CLIENT_ID=", "GOOGLE_CLIENT_SECRET="],
  "callbacks": ["http://localhost:3000/api/auth/callback/google"]
}
```

- `dependencies` — mescladas em `package.json` (dedup: se já existir, mantém a versão do base/maior).
- `env` — cada par vira uma linha inserida no sentinel `@extras:env-vars` de `src/server/env.ts`.
- `envExample` — linhas anexadas ao `.env.example`.
- `callbacks` — apenas impressas no fim pelo materializador (instruções ao usuário); não alteram código.

Todos os campos são opcionais.

---

## 4. Sentinels disponíveis no `template/base/`

| Sentinel | Arquivo | Para |
|---|---|---|
| `@extras:auth-imports` | `src/auth.ts` | imports de plugins/helpers |
| `@extras:auth-plugins` | `src/auth.ts` | elementos do array `plugins` |
| `@extras:social-providers` | `src/auth.ts` | blocos `if (env.X) socialProviders.x = {...}` |
| `@extras:rate-limit-rules` | `src/auth.ts` | regras em `rateLimit.customRules` |
| `@extras:trusted-origins` | `src/auth.ts` | origens extras (apple) |
| `@extras:client-imports` | `src/lib/auth-client.ts` | imports de client plugins |
| `@extras:client-plugins` | `src/lib/auth-client.ts` | elementos do array `plugins` do client |
| `@extras:env-vars` | `src/server/env.ts` | chaves Zod opcionais |
| `@extras:schema-exports` | `src/database/schema/index.ts` | `export * from './X'` |
| `@extras:enabled-providers` | `src/server/routers/auth.ts` | flags de providers OAuth ativos (consumido pela UI) |
| `@extras:site-header-imports` | `src/components/site-header.tsx` | imports de componentes do header |
| `@extras:site-header-actions` | `src/components/site-header.tsx` | ações no header (antes de `<ThemeToggle/>`) |
| `@extras:trusted-providers` | `src/auth.ts` | provedores em `account.accountLinking.trustedProviders` |
| `@extras:layout-imports` | `src/components/default-layout.tsx` | imports de componentes de `default-layout.tsx` |
| `@extras:layout-prompts` | `src/components/default-layout.tsx` | montagem de prompts (ex.: `<PasskeyPrompt/>`) |
| `@extras:login-imports` | `src/pages/login.tsx` | imports de componentes de `login.tsx` |
| `@extras:login-oauth` | `src/pages/login.tsx` | botões OAuth |
| `@extras:login-passkey` | `src/pages/login.tsx` | botão passkey |
| `@extras:login-magic-link` | `src/pages/login.tsx` | UI magic-link |
| `@extras:signup-imports` | `src/pages/signup.tsx` | imports de componentes de `signup.tsx` |
| `@extras:signup-oauth` | `src/pages/signup.tsx` | botões OAuth |
| `@extras:signup-magic-link` | `src/pages/signup.tsx` | UI magic-link |
| `@extras:settings-imports` | `src/pages/settings.tsx` | imports de componentes de `settings.tsx` |
| `@extras:settings-sections` | `src/pages/settings.tsx` | `<PasskeysSection/>` etc. |
| `@extras:security-imports` | `src/components/settings/security-section.tsx` | imports de componentes de segurança (ex.: `TwoFactorSettings`) |
| `@extras:security-2fa-block` | `src/components/settings/security-section.tsx` | toggle 2FA |
| `@extras:security-2fa-dialog` | `src/components/settings/security-section.tsx` | `<TwoFactorSetupDialog/>` |

> O materializador remove qualquer sentinel não preenchido ao final, deixando o arquivo limpo.

---

## 5. Resolução combo → features (doc §2.1)

| Combo | Features atômicas |
|---|---|
| `email` | (base, nenhum extra de login) |
| `social` | + `oauth-*` selecionados |
| `passwordless` | `magic-link` + `passkey` + `remove-key emailAndPassword` |
| `all` | `magic-link` + `passkey` + `oauth-*` selecionados |

Add-ons (ortogonais): `2fa`, `organization`.
