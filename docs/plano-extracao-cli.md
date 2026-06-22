# Plano — Extração `template/base` + `extras/` (rumo à CLI `create-next-trpc`)

> Objetivo: transformar o projeto monolítico atual num **`template/base/` mínimo** + **`extras/<feature>/` aditivos**, com um **materializador** que monta qualquer combo num diretório temporário e roda as verificações. Pré-requisito do passo "testar cada combo" (doc [[variability-matrix]] §6) e da publicação no npm (§7).
>
> **Modelo escolhido:** aditivo (base mínimo → soma features via patches por _sentinel_). Decidido com o usuário.
>
> **Status:** plano aprovado pendente. Nenhuma alteração ainda.

---

## Fase 0 — Discovery (CONCLUÍDA)

Mapeamento `file:line` de todo o código por feature (4 agentes). Consolidado abaixo.

### 0.1 APIs / fatos confirmados (não assumir, foi lido)

- **`socialProviders`** em `src/auth.ts:18-30` é objeto vazio preenchido por `if (env.GOOGLE_*)` / `if (env.GITHUB_*)`. OAuth usa `signIn.social({provider})` (método **core**, não precisa de client plugin).
- **`enabledProviders`** router (`src/server/routers/auth.ts:7-38`) expõe quais providers estão ativos; a UI de login/signup mostra botões OAuth condicionalmente via `trpc.auth.enabledProviders.useQuery()`.
- **Client plugins** (`src/lib/auth-client.ts:10-14`): `adminClient` (base), `magicLinkClient`, `passkeyClient`, `twoFactorClient`. Métodos como `signIn.magicLink`, `authClient.passkey.*`, `twoFactor.*` **só existem se o plugin estiver registrado** → remover o plugin sem remover a UI quebra o `typecheck`.
- **Procedures** (`src/server/trpc.ts:83-88`): as 6 (`public/protected/manager/admin/org/twoFactor`) são exportadas **incondicionalmente**. Base mantém todas (doc §1.7).
- **Schema**: `drizzle.config.ts` usa glob `./src/database/schema/**` → adicionar/remover arquivo de schema basta, sem patch de config. `seed.ts` só usa `users`+`posts` (agnóstico).
- **Colunas pre-baked na base** (`users.ts`): `role/banned/banReason/banExpires` (admin) e `twoFactorEnabled` (linha 13). `sessions.ts`: `impersonatedBy` (admin). **NÃO** existe `activeOrganizationId`.

### 0.2 Divergências do doc `variability-matrix.md` (corrigir o doc depois)

| Doc dizia | Realidade no código | Ação |
|---|---|---|
| §4.1 `resend` é condicional (magic-link/org) | `resend`+`email.ts`+`RESEND_API_KEY` usados pela **base** (email verification, reset password) | **resend = BASE**; RESEND_API_KEY opcional na base |
| (não menciona i18n) | `@better-auth/i18n` é plugin **base** obrigatório, pt-BR | i18n = BASE |
| §3.2 passkey `.unique()` no `credentialID` | código real: sem `.unique()`, **2 índices** (`userId`, `credentialID`), tem `relations()` | usar a **versão real** do código (não a do doc) |
| §3.5 2fa sem deps | `input-otp` é usado pela UI de 2fa | `input-otp` → extra `2fa` |
| organization "add-on" descrito | **não existe**: só `orgProcedure` (middleware) + falta `activeOrganizationId` | construir do zero conforme §3.6 |
| oauth-discord / oauth-apple | **não existem** no código | construir do zero conforme §3.4 |

### 0.3 Decisões adotadas (avise se discordar)

- **D1 — i18n órfão:** manter TODAS as translations no base (incluindo mensagens de erro de 2fa/passkey). Mensagens não usadas são inertes — não quebram nada. Alternativa (mover para extras) é mais frágil; rejeitada.
- **D2 — Oráculo preservado:** construir `template/base/` como **cópia** do projeto atual (o `src/` raiz fica intacto como referência "all+2fa"). A migração final para o monorepo `create-next-trpc/` (mover/renomear) é fase posterior, fora deste plano. Permite o **invariante de corretude** (Fase 5).
- **D3 — Sentinels:** patches via comentário-marcador `// @extras:<ponto>` no base, substituídos pelo materializador. Sem âncoras de texto frágeis.
- **D4 — OAuth google/github saem do base:** os `if (env.GOOGLE_*)` blocks viram `extras/oauth-google|github`. Base fica com `const socialProviders = {}` + sentinel.

### 0.4 Anti-patterns a evitar

- ❌ Inventar `.unique()`/campos de schema do doc — usar o schema **real** lido.
- ❌ Remover exports de procedure no base (doc §1.7 proíbe).
- ❌ Patch por âncora textual (usar sentinels — D3).
- ❌ Tratar `resend`/i18n como feature (são base — §0.2).
- ❌ Deixar UI de magic-link/passkey/2fa no base após remover o client plugin (quebra typecheck).

---

## Fase 1 — Baseline + estrutura

**O que fazer:**
1. **Commit baseline** (autorizado): `git init` já feito; criar `.gitignore` adequado (node_modules, .env, .next, tmp), `git add -A`, commit `chore: baseline monolith (combo all+2fa) green` na branch `main`. Rede de segurança antes de qualquer mudança.
2. Criar estrutura:
   ```
   template/base/            (vazio por ora — preenchido na Fase 2)
   template/extras/
     magic-link/ passkey/ 2fa/ organization/
     oauth-google/ oauth-github/ oauth-discord/ oauth-apple/
   scripts/materialize.ts    (Fase 4)
   docs/extras-contract.md   (formato de files/patches.json/deps.json)
   ```
3. Definir o **contrato do extra** em `docs/extras-contract.md`:
   - `files/` — arquivos novos (paths relativos preservados, copiados como estão).
   - `patches.json` — lista de `{ sentinel: "@extras:auth-plugins", insert: "<código>" }` (append no ponto do sentinel) e `{ op: "remove-key", file, key }` para o caso `passwordless` (§4.4).
   - `deps.json` — `{ dependencies: {...}, env: { VAR: "z.string()..." }, envExample: ["VAR="], callbacks: ["..."] }`.

**Verificação:** `git log` mostra 1 commit; `ls template/extras` mostra 8 dirs; `docs/extras-contract.md` existe.

**Anti-pattern guard:** não commitar `.env` real nem `node_modules`.

---

## Fase 2 — Construir `template/base/` mínimo e validar isolado

**O que fazer (COPIAR o projeto e PODAR, não transformar in-place):**

1. Copiar todo o projeto para `template/base/` (exceto `node_modules`, `.next`, `tmp`, `template/`, `docs/plano-*`).
2. **Inserir sentinels** nos arquivos owned do base:
   - `src/auth.ts`: `// @extras:auth-imports` (topo dos imports), `// @extras:auth-plugins` (após `admin(),` ~L181), `// @extras:social-providers` (onde ficavam os if-blocks), `// @extras:rate-limit-rules` (dentro de `customRules`), `// @extras:trusted-origins` (no array `trustedOrigins` L41).
   - `src/lib/auth-client.ts`: `// @extras:client-imports`, `// @extras:client-plugins` (após `adminClient(),` L11).
   - `src/server/env.ts`: `// @extras:env-vars` (após `RESEND_API_KEY` — base mantém RESEND).
   - `src/database/schema/index.ts`: `// @extras:schema-exports`.
   - `src/pages/login.tsx`: `// @extras:login-oauth` (L143), `// @extras:login-passkey` (L170), `// @extras:login-magic-link` (L217).
   - `src/pages/signup.tsx`: `// @extras:signup-oauth` (L142), `// @extras:signup-magic-link` (L211).
   - `src/components/settings/security-section.tsx`: `// @extras:security-2fa-block` (L120), `// @extras:security-2fa-dialog` (L227).
   - `src/pages/settings.tsx`: `// @extras:settings-sections` (onde entram PasskeysSection etc., L41).
3. **Remover do base** (vai para os extras):
   - **2fa:** deletar `src/pages/two-factor.tsx`, `src/components/two-factor-setup-dialog.tsx`, `src/database/schema/two-factors.ts`; remover do `auth.ts` o import `twoFactor`, plugin `twoFactor(...)` (L200) e regra rateLimit `/two-factor/verify-totp` (L96); remover `twoFactorClient` do auth-client; remover bloco 2fa do `security-section.tsx` (L120-152, L227-233); remover export de `two-factors` do index; remover dep `input-otp`.
   - **passkey:** deletar `src/components/passkey-prompt.tsx`, `src/components/settings/passkeys-section.tsx`, `src/database/schema/passkeys.ts`; remover import `passkey`/plugin `passkey(...)` (L195-199) e `passkeyClient`; remover `<PasskeysSection/>` de settings; remover export `passkeys` do index; remover dep `@better-auth/passkey`. **Verificar onde `passkey-prompt` é montado** (gap do discovery — provável `_app.tsx`/`index.tsx`) e remover o uso.
   - **magic-link:** remover import `magicLink`/plugin `magicLink(...)` (L182-194) e `magicLinkClient`; remover UI+handler de magic-link de `login.tsx`/`signup.tsx`.
   - **oauth-google/github:** remover os 2 `if (env.GOOGLE_*/GITHUB_*)` blocks (L19-30) e as env keys `GOOGLE_*`/`GITHUB_*`; remover botões OAuth de login/signup. (`enabledProviders` router fica — retorna vazio sem env.)
   - Limpar `.env.example` (manter base + RESEND; remover GOOGLE/GITHUB).
4. **Manter no base:** resend/`email.ts`, i18n + todas as translations (D1), `forgot-password.tsx`, `reset-password.tsx`, `profile-section.tsx`, `sessions-section.tsx`, `danger-section.tsx`, `user-menu.tsx`, `site-header.tsx`, todas as 6 procedures.

**Verificação (gate da fase):**
```bash
cd template/base && pnpm install && pnpm typecheck && pnpm lint
```
Deve passar verde. Se DB disponível: `pnpm db-migrate-dev` cria só as tabelas base.

**Anti-pattern guard:** após remover cada client plugin, `grep -rn "signIn.magicLink\|passkey\.\|twoFactor\." template/base/src` deve voltar vazio.

---

## Fase 3 — Extrair cada `extras/<feature>/`

Para cada extra: `files/` (copiados do que foi removido na Fase 2 / criados novos) + `patches.json` (inserts por sentinel) + `deps.json`.

### 3.1 `extras/2fa`
- `files/`: `src/pages/two-factor.tsx`, `src/components/two-factor-setup-dialog.tsx`, `src/database/schema/two-factors.ts`.
- `patches.json`: import+plugin `twoFactor({issuer})` → `@extras:auth-plugins`; `twoFactorClient(...)` → `@extras:client-plugins`; regra rateLimit → `@extras:rate-limit-rules`; export `two-factors` → `@extras:schema-exports`; bloco 2fa + dialog → `@extras:security-2fa-block`/`@extras:security-2fa-dialog`.
- `deps.json`: `{ dependencies: { "input-otp": "^1.4.2" } }`.

### 3.2 `extras/passkey`
- `files/`: `passkey-prompt.tsx`, `passkeys-section.tsx`, `passkeys.ts` (versão real, §0.2).
- `patches.json`: import+plugin `passkey({rpID,rpName,origin})`; `passkeyClient()`; export `passkeys`; `<PasskeysSection/>` → `@extras:settings-sections`; botão passkey → `@extras:login-passkey`; montagem do prompt onde aplicável.
- `deps.json`: `{ dependencies: { "@better-auth/passkey": "^1.6.15" } }`.

### 3.3 `extras/magic-link`
- `files/`: nenhum (resend/email já é base).
- `patches.json`: import+plugin `magicLink({sendMagicLink})`; `magicLinkClient()`; UI+handler → `@extras:login-magic-link`/`@extras:signup-magic-link`.
- `deps.json`: `{}` (resend já base). Combo `passwordless` aciona `{op:"remove-key", file:"src/auth.ts", key:"emailAndPassword"}` (§4.4).

### 3.4 `extras/oauth-google` e `extras/oauth-github`
- `files/`: nenhum.
- `patches.json`: entry em `socialProviders` → `@extras:social-providers`; botão → `@extras:login-oauth`/`@extras:signup-oauth`.
- `deps.json`: `{ env: { GOOGLE_CLIENT_ID:"...", GOOGLE_CLIENT_SECRET:"..." }, envExample:[...], callbacks:["http://localhost:3000/api/auth/callback/google"] }`.

### 3.5 `extras/oauth-discord` (NOVO — doc §3.4.3) e `extras/oauth-apple` (NOVO — doc §3.4.4)
- discord: análogo a google/github.
- apple: + `files/src/lib/apple-client-secret.ts` (helper JWT), + `@extras:trusted-origins` append `'https://appleid.apple.com'`, + 5 env vars (`APPLE_*`). Validar API `generateAppleClientSecret` na doc BetterAuth antes (https://www.better-auth.com/docs/authentication/apple).

### 3.6 `extras/organization` (NOVO — doc §3.6)
- `files/`: `organizations.ts`, `members.ts`, `invitations.ts` (gerar via `@better-auth/cli generate` + `scripts/split-auth-schema.ts` — **fonte canônica**, não escrever à mão).
- `patches.json`: import+plugin `organization({sendInvitationEmail})`; `organizationClient()`; 3 exports schema; `{op:"append-column", file:"src/database/schema/sessions.ts", content:"activeOrganizationId: uuid('active_organization_id'),"}`.
- `deps.json`: `{}` (resend já base).

**Verificação:** cada `extras/*/patches.json` valida contra schema (Zod) no materializador; sentinels referenciados existem no base (`grep`).

**Anti-pattern guard:** schema de organization/passkey **gerado pela CLI do BetterAuth**, nunca transcrito do doc.

---

## Fase 4 — Materializador `scripts/materialize.ts`

**O que fazer:**
- Input: `{ combo, oauthProviders[], addons[], projectName, outDir }`.
- Passos: copiar `template/base/` → `outDir`; resolver features (combo→features atômicas, §2.1); para cada feature: copiar `files/`, aplicar `patches.json` (substituir `// @extras:<x>` por concatenação dos inserts; aplicar `remove-key`/`append-column`); mesclar `deps.json` em `package.json`/`.env.example`/`env.ts`; dedup de deps; remover sentinels não usados; imprimir callbacks.
- Engine de sentinel: localizar a linha do marcador, inserir conteúdo **antes** dela mantendo indentação; idempotente.

**Verificação:** unit tests do materializador (Vitest) para cada operação (insert, remove-key, append-column, dedup).

**Anti-pattern guard:** falhar (não silenciar) se um sentinel referido não existir no base.

---

## Fase 5 — Testar os 7 combos + invariante de corretude

**O que fazer:** materializar cada combo num dir temp (scratchpad) e rodar `pnpm install && pnpm typecheck && pnpm lint`; onde houver DB, `pnpm db-migrate-dev`. Cobertura do doc §6:
- [ ] base / [ ] `email` / [ ] `social`+google+github / [ ] `passwordless` / [ ] `all`+todos oauth / [ ] `email`+`2fa` / [ ] `social`+`2fa`+`organization`

**Invariante (gate):** materializar `all` (google+github) + `2fa` deve reproduzir o `src/` raiz atual (oráculo verde). `diff -r` ignorando ordenação de imports/sentinels → sem divergência funcional. Prova que a fatia ficou correta.

**Verificação:** script `scripts/test-combos.ts` roda a matriz e reporta verde/vermelho por combo.

---

## Fase 6 — Verificação final

1. `grep` anti-patterns no base e nos materializados: nenhum `signIn.magicLink`/`passkey.`/`twoFactor.` em combos que não incluem a feature.
2. Rodar `scripts/test-combos.ts` — todos verdes.
3. Confirmar invariante (Fase 5) verde.
4. Atualizar `docs/variability-matrix.md` com as correções §0.2 (resend/i18n base, schema real, deps).
5. Marcar checklist §6 do doc.

**Saída:** base + extras validados, materializador testado, matriz coberta. Pronto para a fase seguinte (CLI `cli/` + publicação npm — doc §7.2-7.4, fora deste plano).
