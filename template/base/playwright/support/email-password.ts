import type { Page } from '@playwright/test'

/**
 * Detects whether the email + password auth method is enabled in the
 * materialized project.
 *
 * The `passwordless` combo removes `emailAndPassword` from `src/auth.ts`, so the
 * credential sign-up/sign-in flows are rejected server-side even though the
 * /signup and /login pages still render the password fields. Specs that drive
 * those flows must skip when the method is unavailable.
 *
 * Detection is a side-effect-free probe: POST to the sign-up route with a
 * syntactically valid body but a deliberately too-short password. When the
 * method is disabled BetterAuth answers `EMAIL_PASSWORD_SIGN_UP_DISABLED`
 * before validating the password; when it is enabled the same request fails
 * password-length validation (a different code) and creates no user. Either
 * way nothing is persisted.
 */
export async function emailPasswordEnabled(page: Page): Promise<boolean> {
  const response = await page.request.post('/api/auth/sign-up/email', {
    headers: { 'Content-Type': 'application/json' },
    data: {
      name: 'probe',
      email: `probe-${Date.now()}@example.com`,
      // Below BetterAuth's minimum length on purpose: rejected when enabled,
      // so no account is ever created by the probe.
      password: 'a',
    },
    failOnStatusCode: false,
  })

  let code: string | undefined
  try {
    code = ((await response.json()) as { code?: string }).code
  } catch {
    code = undefined
  }

  return code !== 'EMAIL_PASSWORD_SIGN_UP_DISABLED'
}
