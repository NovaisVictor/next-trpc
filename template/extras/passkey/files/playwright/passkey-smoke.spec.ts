import { expect, test } from '@playwright/test'
import { waitForLink } from './support/dev-mailbox'
import { dismissPasskeyPrompt } from './support/passkey-prompt'

/**
 * Presence smoke test for the `passkey` extra. WebAuthn can't be exercised
 * headlessly without a virtual authenticator, so we only assert the UI surfaces
 * render:
 *   - the "Continuar com passkey" button on /login
 *   - the PasskeysSection card on /settings (for a logged-in user)
 *
 * The logged-in session is established via magic link, which ships alongside
 * passkey in the `passwordless` combo (email+password is removed there).
 */

test('passkey login button renders on /login', async ({ page }) => {
  await page.goto('/login')
  await expect(
    page.getByRole('button', { name: 'Continuar com passkey' }),
  ).toBeVisible()
})

test('passkeys section renders on /settings', async ({ page }) => {
  const email = `passkey-${Date.now()}@example.com`

  // Log in via magic link to reach an authenticated /settings.
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Enviar link mágico' }).click()
  const link = await waitForLink('magic-link', email)
  await page.goto(link)
  // Let the post-verification redirect settle so the session cookie is set.
  await page.waitForURL('**/')
  await page.waitForLoadState('networkidle')

  await page.goto('/settings')
  // The registration prompt opens after login and also renders an
  // "Adicionar passkey" button; dismiss it so the assertion targets the
  // PasskeysSection's button unambiguously (no strict-mode double match).
  await dismissPasskeyPrompt(page)
  await expect(page.getByText('Passkeys')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Adicionar passkey' }),
  ).toBeVisible()
})
