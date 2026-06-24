import { expect, test } from '@playwright/test'
import { waitForLink } from './support/dev-mailbox'
import { emailPasswordEnabled } from './support/email-password'
import { dismissPasskeyPrompt } from './support/passkey-prompt'

/**
 * End-to-end coverage of the email + password auth flows the base template
 * ships with:
 *   1. signup → email verification → login → /settings → logout
 *   2. forgot password → reset link → new password → login with new password
 *
 * Runs serially: the second flow logs in with a fresh account created in the
 * first block, and both share the dev-mailbox log file.
 */

test.describe.configure({ mode: 'serial' })

// The `passwordless` combo removes email + password sign-in, so these flows
// have nothing to exercise there. Detect once and skip the whole file.
test.beforeEach(async ({ page }) => {
  test.skip(
    !(await emailPasswordEnabled(page)),
    'email + password auth is disabled in this combo (passwordless)',
  )
})

const PASSWORD = 'sup3r-secret-pw'

async function signUp(
  page: import('@playwright/test').Page,
  user: { name: string; email: string; password: string },
) {
  await page.goto('/signup')
  await page.getByLabel('Nome').fill(user.name)
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Senha').fill(user.password)
  // Terms checkbox is required before the submit button enables.
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()

  // Success state replaces the form with a confirmation message.
  await expect(page.getByText(/Conta criada/i)).toBeVisible()
}

async function loginWithPassword(
  page: import('@playwright/test').Page,
  email: string,
  password: string,
) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

test('signup, verify email, login, see settings, logout', async ({ page }) => {
  const email = `signup-${Date.now()}@example.com`
  const name = 'Test User'

  await signUp(page, { name, email, password: PASSWORD })

  // The server logs the verification link; visiting it verifies the account.
  const verifyLink = await waitForLink('verify-email', email)
  await page.goto(verifyLink)
  // autoSignInAfterVerification + callbackURL='/' lands us on the home page.
  await page.waitForLoadState('networkidle')

  // Sign in explicitly to assert the credential flow works regardless of the
  // auto-sign-in side effect.
  await loginWithPassword(page, email, PASSWORD)
  await page.waitForURL('**/')

  // Visit settings — the profile section shows the account email.
  await page.goto('/settings')
  await expect(
    page.getByRole('heading', { name: 'Configurações' }),
  ).toBeVisible()
  // "Perfil" is a card title (rendered as a div), so match by its description.
  await expect(
    page.getByText('Atualize seu nome e veja seu email.'),
  ).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue(email)

  // With the passkey extra the registration prompt opens over the header after
  // login; clear it so the user-menu click isn't intercepted by its overlay.
  await dismissPasskeyPrompt(page)

  // Log out via the user menu in the header.
  await page.getByRole('button', { name: 'Menu do usuário' }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()

  // After logout the header shows the anonymous "Entrar" / "Criar conta" links.
  await expect(page.getByRole('link', { name: 'Entrar' }).first()).toBeVisible()
})

test('forgot password, reset, login with new password', async ({ page }) => {
  const email = `reset-${Date.now()}@example.com`
  const newPassword = 'brand-new-pw-99'

  // Create + verify an account to reset.
  await signUp(page, { name: 'Reset User', email, password: PASSWORD })
  const verifyLink = await waitForLink('verify-email', email)
  await page.goto(verifyLink)
  await page.waitForLoadState('networkidle')

  // Request a password reset.
  await page.goto('/forgot-password')
  // autoSignInAfterVerification leaves us logged in, so the passkey extra's
  // registration prompt may open and intercept clicks; clear it first.
  await dismissPasskeyPrompt(page)
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Enviar link' }).click()
  await expect(page.getByText(/enviamos um link/i)).toBeVisible()

  // Follow the reset link and set a new password.
  const resetLink = await waitForLink('reset-password', email)
  await page.goto(resetLink)
  await expect(
    page.getByText('Escolha uma nova senha de pelo menos 8 caracteres.'),
  ).toBeVisible()
  await page.getByLabel('Nova senha').fill(newPassword)
  await page.getByLabel('Confirmar senha').fill(newPassword)
  await page.getByRole('button', { name: 'Redefinir senha' }).click()

  // Redirects to /login?reset=ok with the success banner.
  await page.waitForURL('**/login**')
  await expect(page.getByText(/Senha redefinida com sucesso/i)).toBeVisible()

  // Log in with the new password.
  await loginWithPassword(page, email, newPassword)
  await page.waitForURL('**/')

  // Confirm the session is active by reaching settings.
  await page.goto('/settings')
  await expect(page.getByLabel('Email')).toHaveValue(email)
})
