---
description: Verifica se os schemas Drizzle de auth estão em sincronia com o que o BetterAuth CLI gera. Reporta drift sem sobrescrever arquivos.
---

Você deve verificar se os schemas Drizzle de auth do projeto estão alinhados com o que o `@better-auth/cli generate` produz a partir do `src/auth.ts` atual.

## Passos

### 1. Gerar schema canônico em local temporário

```bash
mkdir -p /tmp/auth-drift-check && bunx --bun @better-auth/cli generate --config ./src/auth.ts --output /tmp/auth-drift-check/schema.ts -y
```

### 2. Comparar com schemas atuais

Para cada tabela esperada (`accounts`, `verifications`, `passkeys`, `two_factors`, `organizations`, `members`, `invitations`, `users`, `sessions`):

- Ler `src/database/schema/<table>.ts`
- Ler bloco correspondente em `/tmp/auth-drift-check/schema.ts`
- Comparar field-by-field:
  - Field names (case-sensitive — `credentialID` ≠ `credentialId`)
  - Types (`text`/`integer`/`boolean`/`timestamp`)
  - Modifiers (`.notNull()`, `.unique()`, FK `.references()`)

### 3. Reportar drift

Output formato:

```
ACCOUNTS: ✓ in sync
PASSKEYS: ⚠ drift detected
  - credentialID: expected text, got uuid
  - missing column: aaguid
SESSIONS: ⚠ drift detected (owned table)
  - plugin expects: activeOrganizationId (uuid)
```

Para tabelas plugin com drift: sugerir `bun run db-sync-auth-schema`.
Para owned tables (`users`, `sessions`): drift é manual — listar campos a adicionar.

### 4. Cleanup

```bash
rm -rf /tmp/auth-drift-check
```

## Convenções esperadas (NÃO são drift)

- `id: uuid('id').primaryKey().defaultRandom()` ← projeto usa uuid, CLI gera `text("id").primaryKey()`. **Não reportar como drift.**
- `*_id: uuid(...).references(...)` ← mesmo motivo, só quando FK.
- `timestamp(...).defaultNow().notNull()` ← projeto adiciona `defaultNow()`. CLI gera `.notNull()` puro.

Estes são transformações esperadas que o `split-auth-schema.ts` aplica. Reporte como drift apenas quando o nome/tipo da coluna diverge — não a presença de `.defaultRandom()` ou `.defaultNow()`.
