---
description: Scaffold a Drizzle schema file for a new entity and update the barrel export. Usage: /add-schema <Entity> (PascalCase singular, e.g. /add-schema User)
---

You are scaffolding a new Drizzle ORM schema following the conventions of this project.

The entity name is: $ARGUMENTS

Follow these steps exactly:

## Step 1 — Read reference files

Read these files:
- `src/database/schema/posts.ts` — exact pattern to replicate
- `src/database/schema/index.ts` — barrel to update

## Step 2 — Derive names

From the entity argument (e.g. "User"):
- EntityName = PascalCase singular (e.g. `User`)
- entityName = camelCase singular (e.g. `user`)
- tableName = plural snake_case (e.g. `users`)
- fileName = kebab-case singular (e.g. `user`)
- tableVar = plural camelCase (e.g. `users`)

## Step 3 — Create the schema file

Create `src/database/schema/<fileName>.ts`:

```ts
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const <tableVar> = pgTable('<tableName>', {
  id: uuid('id').primaryKey().defaultRandom(),
  // TODO: add entity-specific columns here
  // Each column: camelCase in TS, snake_case string in pgTable()
  // Example:
  // name: text('name').notNull(),
  // email: text('email').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export type <EntityName> = typeof <tableVar>.$inferSelect
export type New<EntityName> = typeof <tableVar>.$inferInsert
```

Rules:
- Always include `id` (uuid, PK, defaultRandom), `createdAt`, `updatedAt`
- Column names in DB are snake_case strings; TS keys are camelCase
- Always export `$inferSelect` as `<EntityName>` and `$inferInsert` as `New<EntityName>`
- Add reasonable columns for the entity based on its name (infer from context)

## Step 4 — Update the barrel

Edit `src/database/schema/index.ts` to add:

```ts
export * from './<fileName>'
```

## Step 5 — Report

Tell the user:
- File created: `src/database/schema/<fileName>.ts`
- Updated: `src/database/schema/index.ts`
- Next: run `pnpm db-migrate-dev` to push the schema to the database
- Suggest running `/add-router <entityName>` to create the tRPC router
