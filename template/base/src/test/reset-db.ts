import { sql } from 'drizzle-orm'
import { db } from '~/database/client'

// Truncates every table in the public schema. Discovers tables from the
// catalog so it works for any materialized combo (no hard-coded table list).
// CASCADE handles FKs; RESTART IDENTITY resets sequences.
export async function resetDb() {
  const rows = (await db.execute(sql`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '__drizzle_migrations'
  `)) as unknown as Array<{ tablename: string }>

  if (rows.length === 0) return

  const tables = rows.map((r) => `"public"."${r.tablename}"`).join(', ')
  await db.execute(
    sql.raw(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE;`),
  )
}
