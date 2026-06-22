import { db, client } from './client'
import { posts, users } from './schema'

const SEED_USER_ID = '00000000-0000-0000-0000-000000000001'
const FIRST_POST_ID = '5c03994c-fc16-47e0-bd02-d218a370a078'

async function main() {
  await db
    .insert(users)
    .values({
      id: SEED_USER_ID,
      name: 'Seed Bot',
      email: 'seed@example.com',
      emailVerified: true,
      role: 'admin',
    })
    .onConflictDoNothing({ target: users.id })

  await db
    .insert(posts)
    .values({
      id: FIRST_POST_ID,
      title: 'First Post',
      text: 'This is an example post generated from `database/seed.ts`',
      authorId: SEED_USER_ID,
    })
    .onConflictDoNothing({ target: posts.id })

  console.log('Seed complete')
  await client?.end()
  process.exit(0)
}

main().catch(async (e) => {
  console.error(e)
  await client?.end()
  process.exit(1)
})
