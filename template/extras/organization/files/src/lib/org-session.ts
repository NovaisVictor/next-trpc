import { authClient } from '~/lib/auth-client'

/**
 * Forces a fresh session fetch bypassing the client cookie cache.
 *
 * The server reads `session.activeOrganizationId` from the persisted session,
 * but the client keeps a cached session. After `setActive`/`create`/`leave`
 * mutate the active organization server-side, call this so dependent UI
 * (org-scoped procedures, switcher state) observes the new value immediately.
 */
export async function refreshSession() {
  return authClient.getSession({ query: { disableCookieCache: true } })
}
