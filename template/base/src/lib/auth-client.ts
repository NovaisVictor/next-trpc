import { adminClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
// @extras:client-imports

export const authClient = createAuthClient({
  plugins: [
    adminClient(),
    // @extras:client-plugins
  ],
})

export const { signIn, signUp, signOut, useSession } = authClient
