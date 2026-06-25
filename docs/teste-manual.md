# Teste manual dos combos

Roteiro para clicar cada combo na mão. Usa `pnpm try-combo`, que materializa um combo, cria um banco de dev dedicado (`next_trpc_dev_<id>` no Postgres de teste em `localhost:5433`), configura `.env` (`NODE_ENV=development`), instala, migra e semeia.

> **Pré-requisito:** o Postgres de teste de pé — `docker start next-trpc-test-db`. E a porta 3000 livre (`lsof -ti tcp:3000 | xargs kill -9` se preciso).

## Subir um combo

```bash
pnpm try-combo --combo=<email|social|passwordless|all> [--oauth=google,github,discord,apple] [--addons=2fa,organization]
# ele imprime o diretório; depois:
cd <dir impresso> && pnpm dev
# abrir http://localhost:3000
```

**Emails não são enviados** — os links (`[verify-email]`, `[reset-password]`, `[magic-link]`, `[change-email]`, `[org-invite]`) são **impressos no console do `pnpm dev`**. Copie de lá e cole no browser. (Para email real, passe `RESEND_API_KEY=...`.)

## Os 6 combos (§6)

| Combo | Comando |
|---|---|
| base / email | `pnpm try-combo --combo=email` |
| social | `GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… GITHUB_CLIENT_ID=… GITHUB_CLIENT_SECRET=… pnpm try-combo --combo=social --oauth=google,github` |
| passwordless | `pnpm try-combo --combo=passwordless` |
| all | `…creds OAuth… pnpm try-combo --combo=all --oauth=google,github,discord,apple` |
| email + 2fa | `pnpm try-combo --combo=email --addons=2fa` |
| social + 2fa + org | `…creds OAuth… pnpm try-combo --combo=social --oauth=google,github --addons=2fa,organization` |

> **Dica:** para exercitar quase tudo sem criar OAuth apps, use `pnpm try-combo --combo=all --addons=2fa,organization` (email/senha + magic-link + passkey + 2FA + organização — só OAuth fica de fora).

## O que clicar, por feature

### Email + senha (base — todos exceto passwordless)
1. **Criar conta** em `/signup` (nome, email, senha, aceitar termos).
2. No console do `pnpm dev`, copie o link `[verify-email] <email> → …` → abra → cai logado.
3. **Logout** (menu do usuário) → **Login** em `/login`.
4. `/settings`: editar **nome** (perfil), **trocar senha** (segurança), **sessões** (revogar outras), **deletar conta** (danger).
5. **Esqueci a senha**: `/forgot-password` → link `[reset-password]` no console → definir nova senha → login.

### Trocar email (base)
`/settings` → Perfil → "Alterar email" → novo email. Fluxo de **dois hops**: (a) link `[change-email]` vai ao email **atual** → abrir; (b) depois um `[verify-email]` vai ao **novo** email → abrir → `/settings` mostra o novo email.

### Magic-link (passwordless, all)
`/login` → digite o email → "Enviar link mágico" → link `[magic-link]` no console → abrir → logado.

### Passkey (passwordless, all) — precisa de biometria/PIN do dispositivo
`/settings` → "Adicionar passkey" (Touch ID / Windows Hello / chave). Depois **logout** → `/login` → "Continuar com passkey".

### 2FA (combos com `--addons=2fa`) — precisa de app autenticador
`/settings` → Segurança → **Ativar 2FA** → confirme a senha → escaneie o QR com **Google Authenticator / Authy** (ou copie o segredo) → digite o código de 6 dígitos → **salve os backup codes**. Depois **logout** → login → tela `/two-factor` → digite o código do app (ou um backup code).

### OAuth (combos `social`/`all` com creds) — precisa criar OAuth apps
1. Crie um app OAuth no provider (Google/GitHub/…), com callback `http://localhost:3000/api/auth/callback/<provider>`.
2. Passe as creds ao `try-combo` (env vars). Os botões "Continuar com X" aparecem em `/login` e `/signup`.
3. Em `/settings` → **Contas vinculadas**: vincular/desvincular providers.

### Organization (combos com `--addons=organization`)
1. `/settings` → criar organização (nome + slug) → o **switcher** aparece no header.
2. Seção **Membros** → convidar `outro@email.com` (role member) → link `[org-invite] … → /invite/<id>` no console.
3. Abra o link numa **janela anônima** (ou outro usuário): faça signup/login → aceite o convite → vira membro.
4. Como owner: troque de org no switcher; promova/remova o membro; **sair**/**deletar** org (danger).

## Limpeza

Os projetos ficam em `~/next-trpc-try/<combo>/` e os bancos em `next_trpc_dev_<id>` (5433). Para recomeçar do zero, basta re-rodar `pnpm try-combo` (ele recria o diretório; o banco é reusado — drope manualmente se quiser estado limpo).
