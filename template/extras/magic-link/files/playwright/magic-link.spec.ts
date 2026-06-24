import { expect, test } from '@playwright/test'
import { waitForLink } from './support/dev-mailbox'
import { dismissPasskeyPrompt } from './support/passkey-prompt'

/**
 * Magic-link sign-in flow for the `magic-link` extra:
 *   /login → enter email → "Enviar link mágico" → follow the logged link → in.
 *
 * Magic link creates the account on first use, so no prior signup is needed.
 */

test('sign in via magic link', async ({ page }) => {
  const email = `magic-${Date.now()}@example.com`

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Enviar link mágico' }).click()

  // The button is replaced by a "check your inbox" confirmation.
  await expect(page.getByText(/caixa de entrada/i)).toBeVisible()

  // Follow the magic link the server logged. It verifies, sets the session
  // cookie and redirects to callbackURL='/'.
  const link = await waitForLink('magic-link', email)
  await page.goto(link)
  // Wait for the post-verification redirect to settle before navigating on,
  // so the session cookie is in place.
  await page.waitForURL('**/')
  await page.waitForLoadState('networkidle')

  // Confirm the session is active by reaching a protected page. /settings
  // redirects anonymous users to /login, so staying there proves we're in.
  await page.goto('/settings')
  // In the `passwordless`/`all` combos the passkey extra opens a registration
  // prompt over the page after login; dismiss it before asserting on /settings.
  await dismissPasskeyPrompt(page)
  await expect(
    page.getByRole('heading', { name: 'Configurações' }),
  ).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue(email)
})
