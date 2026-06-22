import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { auth } from '~/auth'
import { env } from '~/server/env'
import { protectedProcedure, publicProcedure, router } from '../trpc'

export const authRouter = router({
  enabledProviders: publicProcedure.query(() => ({
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  })),

  setPassword: protectedProcedure
    .input(
      z.object({
        newPassword: z
          .string()
          .min(8)
          .max(128)
          .describe('Nova senha — mínimo 8 caracteres'),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      try {
        await auth.api.setPassword({
          body: { newPassword: input.newPassword },
          headers: ctx.headers,
        })
        return { ok: true as const }
      } catch (cause) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            cause instanceof Error ? cause.message : 'Falha ao definir senha',
        })
      }
    }),
})
