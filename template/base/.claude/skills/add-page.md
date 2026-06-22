---
description: Scaffold Next.js list + detail pages for an entity using tRPC hooks (useInfiniteQuery + useQuery). Usage: /add-page <entity> (e.g. /add-page user)
---

You are scaffolding Next.js pages for a new entity following the conventions of this project.

The entity name is: $ARGUMENTS

Follow these steps exactly:

## Step 1 — Read reference files

Read these files to understand the exact patterns to replicate:
- `src/pages/index.tsx` — list page with useInfiniteQuery + useMutation
- `src/pages/post/[id].tsx` — detail page with useQuery, loading/error states
- `src/utils/trpc.ts` — RouterOutput type location
- `src/server/routers/_app.ts` — confirm the entity router exists

## Step 2 — Derive names

From the entity argument (e.g. "user"):
- entityName = singular camelCase (e.g. `user`)
- EntityName = PascalCase (e.g. `User`)
- entitiesName = plural (e.g. `users`)
- pageDir = kebab-case (e.g. `user`)

## Step 3 — Create the list page

Create `src/pages/<pageDir>/index.tsx`:

```tsx
import type { inferProcedureInput } from '@trpc/server'
import Link from 'next/link'
import { Fragment } from 'react'
import type { AppRouter } from '~/server/routers/_app'
import { trpc } from '~/utils/trpc'
import type { NextPageWithLayout } from '~/pages/_app'

const <EntityName>ListPage: NextPageWithLayout = () => {
  const utils = trpc.useUtils()
  const listQuery = trpc.<entityName>.list.useInfiniteQuery(
    { limit: 10 },
    { getNextPageParam: (lastPage) => lastPage.nextCursor },
  )

  const addMutation = trpc.<entityName>.add.useMutation({
    async onSuccess() {
      await utils.<entityName>.list.invalidate()
    },
  })

  return (
    <div className="flex flex-col">
      <div className="flex flex-col py-8 items-start gap-y-2">
        <h2 className="text-3xl font-semibold">
          <EntityName>s
          {listQuery.status === 'pending' && ' (loading)'}
        </h2>

        <button
          className="bg-gray-900 p-2 rounded-md font-semibold disabled:bg-gray-700 disabled:text-gray-400"
          onClick={() => listQuery.fetchNextPage()}
          disabled={!listQuery.hasNextPage || listQuery.isFetchingNextPage}
          type="button"
        >
          {listQuery.isFetchingNextPage
            ? 'Loading more...'
            : listQuery.hasNextPage
              ? 'Load More'
              : 'Nothing more to load'}
        </button>

        {listQuery.data?.pages.map((page, index) => (
          <Fragment key={page.items[0]?.id || index}>
            {page.items.map((item) => (
              <article key={item.id}>
                <h3 className="text-2xl font-semibold">{item.id}</h3>
                <Link className="text-gray-400" href={`/<pageDir>/${item.id}`}>
                  View more
                </Link>
              </article>
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  )
}

export default <EntityName>ListPage
```

Adapt the article content to show meaningful fields from the entity (not just `id`) based on what you know about the schema.

## Step 4 — Create the detail page

Create `src/pages/<pageDir>/[id].tsx`:

```tsx
import NextError from 'next/error'
import Link from 'next/link'
import { useRouter } from 'next/router'
import type { NextPageWithLayout } from '~/pages/_app'
import type { RouterOutput } from '~/utils/trpc'
import { trpc } from '~/utils/trpc'

type <EntityName>ByIdOutput = RouterOutput['<entityName>']['byId']

interface <EntityName>ItemProps {
  item: <EntityName>ByIdOutput
}

function <EntityName>Item({ item }: <EntityName>ItemProps) {
  return (
    <div className="flex flex-col justify-center h-full px-8">
      <Link className="text-gray-300 underline mb-4" href="/<pageDir>">
        Back
      </Link>
      <h1 className="text-4xl font-bold">{item.id}</h1>
      <em className="text-gray-400">
        Created {item.createdAt.toLocaleDateString('pt-BR')}
      </em>
      <h2 className="text-2xl font-semibold py-2">Raw data:</h2>
      <pre className="bg-gray-900 p-4 rounded-xl overflow-x-scroll">
        {JSON.stringify(item, null, 4)}
      </pre>
    </div>
  )
}

const <EntityName>ViewPage: NextPageWithLayout = () => {
  const id = useRouter().query.id as string
  const query = trpc.<entityName>.byId.useQuery({ id })

  if (query.error) {
    return (
      <NextError
        title={query.error.message}
        statusCode={query.error.data?.httpStatus ?? 500}
      />
    )
  }

  if (query.status !== 'success') {
    return (
      <div className="flex flex-col justify-center h-full px-8">
        <div className="w-full bg-zinc-900/70 rounded-md h-10 animate-pulse mb-2" />
        <div className="w-2/6 bg-zinc-900/70 rounded-md h-5 animate-pulse mb-8" />
        <div className="w-full bg-zinc-900/70 rounded-md h-40 animate-pulse" />
      </div>
    )
  }

  return <<EntityName>Item item={query.data} />
}

export default <EntityName>ViewPage
```

## Step 5 — Report

Tell the user:
- Files created: `src/pages/<pageDir>/index.tsx` and `src/pages/<pageDir>/[id].tsx`
- If the entity router doesn't exist, suggest running `/add-router <entityName>` first
- Note: adapt the article fields in the list page to show meaningful entity data
