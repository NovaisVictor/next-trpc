import type { Page } from '@playwright/test'

/**
 * Dismisses the passkey-registration prompt if it is currently open.
 *
 * The `passkey` extra mounts `<PasskeyPrompt/>` in the layout. After a logged-in
 * user with no registered passkey lands on any page, it opens a modal dialog
 * ("Entre mais rápido na próxima") whose overlay intercepts pointer events on
 * the header and page content. Specs that interact with the authenticated UI
 * (user menu, /settings) must clear it first.
 *
 * Safe no-op in combos without the passkey extra: the dialog never appears, so
 * the visibility check simply returns false. The prompt loads its passkey list
 * asynchronously, so we give it a short window to surface before giving up.
 */
export async function dismissPasskeyPrompt(page: Page): Promise<void> {
  const dismissButton = page.getByRole('button', { name: 'Talvez depois' })
  try {
    await dismissButton.waitFor({ state: 'visible', timeout: 3000 })
  } catch {
    return
  }
  await dismissButton.click()
  await dismissButton.waitFor({ state: 'hidden' })
}
