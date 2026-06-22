---
description: Scaffold a tRPC router with TDD: generates router + test file + updates _app.ts. Usage: /add-router <entity> (e.g. /add-router user)
---

You are scaffolding a new tRPC router following the TDD and Zod-first conventions of this project.

The entity name is: $ARGUMENTS

Follow these steps exactly:

## Step 1 — Read reference files

Read these files to understand the exact patterns to replicate:
- `src/server/routers/post.ts` — router pattern with Zod-maximized inputs
- `src/server/routers/post.test.ts` — test pattern with createCaller
- `src/server/routers/_app.ts` — root router to update
- `src/database/schema/index.ts` — check if the entity schema already exists

## Step 2 — Derive names

From the entity argument (e.g. "user"):
- entityName = singular camelCase (e.g. `user`)
- EntityName = PascalCase (e.g. `User`)
- tableName = plural (e.g. `users`)
- routerVar = `${entityName}Router`
- schemaVar = tableName (e.g. `users`)

## Step 3 — Create the test file FIRST (TDD)

Create `src/server/routers/<entityName>.test.ts`:

```ts
import type { inferProcedureInput } from '@trpc/server'
import { createContextInner } from '../context'
import type { AppRouter } from './_app'
import { createCaller } from './_app'

test('add and get <entityName>', async () => {
  const ctx = await createContextInner({})
  const caller = createCaller(ctx)

  const input: inferProcedureInput<AppRouter['<entityName>']['add']> = {
    // TODO: fill in required fields matching the add procedure input schema
  }

  const item = await caller.<entityName>.add(input)
  const byId = await caller.<entityName>.byId({ id: item.id })

  expect(byId).toMatchObject(input)
})

test('list <tableName>', async () => {
  const ctx = await createContextInner({})
  const caller = createCaller(ctx)

  const result = await caller.<entityName>.list({ limit: 5 })
  expect(result).toHaveProperty('items')
  expect(result).toHaveProperty('nextCursor')
  expect(Array.isArray(result.items)).toBe(true)
})
```

Fill in realistic field values based on the schema if it exists, or use placeholder strings.

## Step 4 — Create the router

Create `src/server/routers/<entityName>.ts` following this pattern (Zod maximized, rich descriptions):

```ts
import { router, publicProcedure } from '../trpc'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { db } from '~/database/client'
import { <tableName> } from '~/database/schema'
import { eq, desc } from 'drizzle-orm'

export const <routerVar> = router({
  list: publicProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(100).nullish().describe('Número de itens por página'),
        cursor: z.string().uuid().nullish().describe('ID do último item da página anterior'),
      }),
    )
    .query(async ({ input }) => {
      const limit = input.limit ?? 50
      const { cursor } = input

      const rows = await db
        .select()
        .from(<tableName>)
        .orderBy(desc(<tableName>.createdAt))
        .limit(limit + 1)

      const cursorIndex = cursor ? rows.findIndex((r) => r.id === cursor) : -1
      const items = cursorIndex >= 0 ? rows.slice(cursorIndex + 1) : rows

      let nextCursor: string | undefined = undefined
      if (items.length > limit) {
        const nextItem = items.pop()!
        nextCursor = nextItem.id
      }

      return { items: items.reverse(), nextCursor }
    }),

  byId: publicProcedure
    .input(z.object({ id: z.string().uuid().describe('ID único do registro') }))
    .query(async ({ input }) => {
      const [item] = await db
        .select()
        .from(<tableName>)
        .where(eq(<tableName>.id, input.id))
        .limit(1)

      if (!item) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `No <entityName> with id '${input.id}'`,
        })
      }
      return item
    }),

  add: publicProcedure
    .input(
      z.object({
        // TODO: add entity-specific fields with Zod constraints and .describe()
        // Example:
        // name: z.string().min(1).max(100).describe('Nome do registro'),
      }),
    )
    .mutation(async ({ input }) => {
      const [item] = await db.insert(<tableName>).values(input).returning()
      return item!
    }),
})
```

Replace the `// TODO` comment in the `add` input with actual fields derived from the entity's Drizzle schema (if it exists in `src/database/schema/`). Every field must have Zod constraints and `.describe()`.

## Step 5 — Update _app.ts

Edit `src/server/routers/_app.ts` to import and register the new router:

```ts
import { <routerVar> } from './<entityName>'

export const appRouter = router({
  healthcheck: publicProcedure.query(() => 'yay!'),
  post: postRouter,
  <entityName>: <routerVar>,  // add this line
})
```

## Step 6 — Report

Tell the user:
- Files created: `src/server/routers/<entityName>.ts` and `src/server/routers/<entityName>.test.ts`
- Updated: `src/server/routers/_app.ts`
- Next step: run `pnpm test-unit` to see the test fail (red), then implement the missing fields
- If the schema doesn't exist yet, suggest running `/add-schema <EntityName>` first
