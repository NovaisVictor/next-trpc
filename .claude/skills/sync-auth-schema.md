---
description: Regenera os schemas Drizzle de auth a partir do source canônico do BetterAuth via CLI. Use após adicionar/remover plugin no auth.ts. Evita field-name e type mismatches com plugins.
---

# Sync Auth Schemas (CLI-driven)

Plugins do BetterAuth definem schemas canônicos em `node_modules/<plugin>/dist/`. Copiar à mão tem dois riscos:

1. Field names com casing diferente (ex: `credentialID` vs `credentialId`)
2. Tipos errados (ex: `text` vs `integer` para `counter`)

Solução: usar `@better-auth/cli generate` como fonte de verdade. Script local divide o output em arquivos por tabela (kebab-case), preserva convenções do projeto (uuid PKs com `.defaultRandom()`, timestamps com `.defaultNow()`).

## Quando rodar

- Adicionar plugin (passkey, twoFactor, organization, etc.) ao `src/auth.ts`
- Remover plugin
- Após `bun update better-auth` ou `bun update @better-auth/<plugin>`

## Comando

```bash
bun run db-sync-auth-schema
```

Executa:

1. `bunx @better-auth/cli generate --output ./tmp/auth-schema.ts -y`
2. `bun scripts/split-auth-schema.ts` — parseia + escreve um arquivo por tabela
3. Limpa `tmp/`

Depois rodar:

```bash
bun run db-migrate-dev
```

## O que o script faz

- **Plugin tables** (`accounts`, `verifications`, `passkeys`, `two_factors`, `organizations`, `members`, `invitations`): sobrescreve `src/database/schema/<name>.ts`
- **Owned tables** (`users`, `sessions`): NÃO sobrescreve — apenas reporta colunas faltantes que o plugin espera. Adicionar manualmente
- **Domain tables** (`posts`): ignorado
- **Transformações aplicadas**:
  - `text("id").primaryKey()` → `uuid("id").primaryKey().defaultRandom()`
  - `text("<x>_id").references(...)` → `uuid("<x>_id").references(...)` (somente quando `.references()` presente)
  - `timestamp("created_at").notNull()` → adiciona `.defaultNow()`
  - Append `export type X = typeof <table>.$inferSelect` + `$inferInsert`
- Atualiza `src/database/schema/index.ts` (barrel)

## Owned tables — review manual

Se script reporta colunas faltantes em `users` ou `sessions`, adicionar a mão:

```
[owned tables]
  ⚠ sessions: missing columns from plugin: activeOrganizationId
    add them manually to src/database/schema/sessions.ts
```

→ Editar `sessions.ts`, adicionar `activeOrganizationId: uuid('active_organization_id'),` antes de `createdAt`.

## Verificar drift

Slash command `/verify-auth-schema` roda CLI + compara sem sobrescrever. Use antes de commits para detectar drift acidental.

## Não fazer

- ❌ Não editar `scripts/split-auth-schema.ts` casualmente — testado contra output específico do `@better-auth/cli`
- ❌ Não copiar schemas de docs antigas (`plugin-auth/skills/auth-schemas.md`) — eram para Elysia/Bun e divergem
- ❌ Não rodar a CLI direto (`bunx @better-auth/cli generate ...`) sem o split — arquivo único quebra convenção do projeto
