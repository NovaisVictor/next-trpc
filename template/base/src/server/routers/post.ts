import { TRPCError } from '@trpc/server'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/database/client'
import { posts, users } from '~/database/schema'
import { protectedProcedure, publicProcedure, router } from '../trpc'

export const postRouter = router({
  list: publicProcedure
    .input(
      z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .nullish()
          .describe('Itens por página'),
        cursor: z
          .string()
          .uuid()
          .nullish()
          .describe('ID do último item da página anterior'),
      }),
    )
    .query(async ({ input }) => {
      const limit = input.limit ?? 50
      const { cursor } = input

      const rows = await db
        .select({
          id: posts.id,
          title: posts.title,
          text: posts.text,
          createdAt: posts.createdAt,
          updatedAt: posts.updatedAt,
          authorName: users.name,
        })
        .from(posts)
        .leftJoin(users, eq(posts.authorId, users.id))
        .orderBy(desc(posts.createdAt))
        .limit(limit + 1)

      const cursorIndex = cursor ? rows.findIndex((r) => r.id === cursor) : -1
      const items = cursorIndex >= 0 ? rows.slice(cursorIndex + 1) : rows

      let nextCursor: string | undefined
      if (items.length > limit) {
        const nextItem = items.pop()!
        nextCursor = nextItem.id
      }

      return { items: items.reverse(), nextCursor }
    }),

  byId: publicProcedure
    .input(
      z.object({
        id: z.string().uuid().describe('ID do post'),
      }),
    )
    .query(async ({ input }) => {
      const [post] = await db
        .select({
          id: posts.id,
          title: posts.title,
          text: posts.text,
          createdAt: posts.createdAt,
          updatedAt: posts.updatedAt,
          authorName: users.name,
        })
        .from(posts)
        .leftJoin(users, eq(posts.authorId, users.id))
        .where(eq(posts.id, input.id))
        .limit(1)

      if (!post) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Post não encontrado',
        })
      }
      return post
    }),

  add: protectedProcedure
    .input(
      z.object({
        title: z
          .string()
          .min(1)
          .max(120)
          .describe('Título do post'),
        text: z
          .string()
          .min(1)
          .max(5000)
          .describe('Conteúdo do post'),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const [post] = await db
        .insert(posts)
        .values({
          title: input.title,
          text: input.text,
          authorId: ctx.user.id,
        })
        .returning()

      return post!
    }),
})
