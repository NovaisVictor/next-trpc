import postgres from 'postgres'

// Creates the target test database if it does not exist yet. Idempotent.
// Connects to the admin `postgres` database to issue CREATE DATABASE.
async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('ensure-test-db: DATABASE_URL is not set.')
  }

  const target = new URL(databaseUrl)
  const dbName = target.pathname.slice(1)
  if (!dbName.includes('_test')) {
    throw new Error(
      `ensure-test-db: refusing to create non-test database "${dbName}".`,
    )
  }

  const adminUrl = new URL(databaseUrl)
  adminUrl.pathname = '/postgres'

  const sql = postgres(adminUrl.toString(), { max: 1 })
  try {
    const existing =
      await sql`SELECT 1 FROM pg_database WHERE datname = ${dbName}`
    if (existing.length === 0) {
      await sql.unsafe(`CREATE DATABASE "${dbName}"`)
      console.log(`[test-db] created database ${dbName}`)
    } else {
      console.log(`[test-db] database ${dbName} already exists`)
    }
  } finally {
    await sql.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
