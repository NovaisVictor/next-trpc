import { expect, test } from '@playwright/test'
import { waitForLink } from './support/dev-mailbox'
import { emailPasswordEnabled } from './support/email-password'
import { dismissPasskeyPrompt } from './support/passkey-prompt'

/**
 * End-to-end coverage of the change-email flow.
 *
 * BetterAuth's change-email is a TWO-hop confirmation when the current email
 * is verified and `emailVerification.sendVerificationEmail` is configured:
 *   1. A `[change-email]` confirmation link is sent to the CURRENT email
 *      (emailA). Following it does NOT yet apply the change — it triggers a
 *      second `[verify-email]` email addressed to the NEW email (emailB).
 *   2. Following that second link applies the change and updates the session.
 *
 * Flow: signup (emailA) → verify → login → /settings → request change to
 * emailB → follow confirmation link (emailA) → follow verification link
 * (emailB) → /settings now shows emailB.
 *
 * Runs serially: shares the dev-mailbox log file across steps.
 */

test.describe.configure({ mode: 'serial' })

// The change-email form lives behind email + password sign-in, which the
// `passwordless` combo removes. Detect once and skip the whole file there.
test.beforeEach(async ({ page }) => {
  test.skip(
    !(await emailPasswordEnabled(page)),
    'email + password auth is disabled in this combo (passwordless)',
  )
})

const PASSWORD = 'sup3r-secret-pw'

test('change email, confirm via link sent to current email', async ({
  page,
}) => {
  const stamp = Date.now()
  const emailA = `change-a-${stamp}@example.com`
  const emailB = `change-b-${stamp}@example.com`

  // Sign up and verify emailA.
  await page.goto('/signup')
  await page.getByLabel('Nome').fill('Change User')
  await page.getByLabel('Email').fill(emailA)
  await page.getByLabel('Senha').fill(PASSWORD)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText(/Conta criada/i)).toBeVisible()

  const verifyLink = await waitForLink('verify-email', emailA)
  await page.goto(verifyLink)
  await page.waitForLoadState('networkidle')

  // Log in.
  await page.goto('/login')
  await page.getByLabel('Email').fill(emailA)
  await page.getByLabel('Senha').fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL('**/')

  // Open settings and request the email change.
  await page.goto('/settings')
  await dismissPasskeyPrompt(page)
  await expect(page.getByLabel('Email')).toHaveValue(emailA)

  await page.getByRole('button', { name: 'Alterar email' }).click()
  await page.getByLabel('Novo email').fill(emailB)
  await page.getByRole('button', { name: 'Enviar confirmação' }).click()
  await expect(
    page.getByText(/Enviamos um link de confirmação para seu email atual/i),
  ).toBeVisible()

  // Hop 1: confirmation link sent to the CURRENT email (emailA). Following it
  // does not apply the change yet — it triggers the verification email below.
  const changeLink = await waitForLink('change-email', emailA)
  await page.goto(changeLink)
  await page.waitForLoadState('networkidle')

  // Hop 2: verification link sent to the NEW email (emailB) applies the change.
  const verifyNewLink = await waitForLink('verify-email', emailB)
  await page.goto(verifyNewLink)
  await page.waitForLoadState('networkidle')

  // Settings now reflects the new email.
  await page.goto('/settings')
  await dismissPasskeyPrompt(page)
  await expect(page.getByLabel('Email')).toHaveValue(emailB)
})
