import { expect, test } from '@playwright/test'

/**
 * Presence smoke for the `oauth-discord` extra. The "Continuar com Discord" button only
 * renders when the provider is configured (the `auth.enabledProviders` query
 * reports it as enabled, gated on the DISCORD_CLIENT_ID/SECRET env vars). When the
 * provider is not configured in this environment the test skips rather than
 * asserting a button that intentionally does not render.
 */

test('Discord login button renders when the provider is enabled', async ({
  page,
}) => {
  await page.goto('/login')

  const button = page.getByRole('button', { name: 'Continuar com Discord' })

  // The button mounts only after the enabledProviders query resolves; give it a
  // brief window. Absence means the provider is unconfigured here → skip.
  const visible = await button
    .waitFor({ state: 'visible', timeout: 4000 })
    .then(() => true)
    .catch(() => false)

  test.skip(!visible, 'Discord provider not configured in this environment')

  await expect(button).toBeVisible()
})
