import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { env } from '~/server/env'
import * as schema from './schema'

const globalForDb = globalThis as typeof globalThis & {
  db?: ReturnType<typeof drizzle>
}

const client = globalForDb.db
  ? undefined
  : postgres(env.DATABASE_URL, { max: 1 })

export { client }

export const db =
  globalForDb.db ?? drizzle(client!, { schema, casing: 'snake_case' })

if (env.NODE_ENV !== 'production') {
  globalForDb.db = db
}
