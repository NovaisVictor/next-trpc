import type * as trpcNext from '@trpc/server/adapters/next'
import { auth } from '~/auth'

type SessionUser = typeof auth.$Infer.Session.user
type SessionData = typeof auth.$Infer.Session.session

type CreateContextOptions = {
  user: SessionUser | null
  session: SessionData | null
  headers: Headers
}

export async function createContextInner(opts: CreateContextOptions) {
  return {
    user: opts.user,
    session: opts.session,
    headers: opts.headers,
  }
}

export type Context = Awaited<ReturnType<typeof createContextInner>>

export async function createContext(
  opts: trpcNext.CreateNextContextOptions,
): Promise<Context> {
  const headers = new Headers()
  for (const [key, value] of Object.entries(opts.req.headers)) {
    if (typeof value === 'string') headers.set(key, value)
    else if (Array.isArray(value)) headers.set(key, value.join(', '))
  }

  const session = await auth.api.getSession({ headers })

  return await createContextInner({
    user: session?.user ?? null,
    session: session?.session ?? null,
    headers,
  })
}
