import { expect, test } from '@playwright/test'
import { authenticator } from 'otplib'
import { waitForLink } from './support/dev-mailbox'

/**
 * 2FA (TOTP) end-to-end flow for the `2fa` extra:
 *   1. sign up + verify a fresh account
 *   2. enable 2FA in /settings, extract the TOTP secret, verify with a code
 *   3. log out, log in again → redirected to /two-factor → submit TOTP → in
 *
 * Uses `otplib` (a dependency of the 2fa extra) to derive valid TOTP codes from
 * the secret the setup dialog exposes.
 */

test.describe.configure({ mode: 'serial' })

const PASSWORD = 'sup3r-secret-pw'

/** Pulls the base32 TOTP secret out of an otpauth:// URI or raw secret string. */
function extractSecret(uriOrSecret: string): string {
  const match = decodeURIComponent(uriOrSecret).match(/secret=([^&]+)/)
  return match ? match[1] : uriOrSecret
}

test('enable 2FA, then log in with a TOTP code', async ({ page }) => {
  const email = `2fa-${Date.now()}@example.com`

  // --- sign up + verify -----------------------------------------------------
  await page.goto('/signup')
  await page.getByLabel('Nome').fill('TwoFA User')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Senha').fill(PASSWORD)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText(/Conta criada/i)).toBeVisible()

  const verifyLink = await waitForLink('verify-email', email)
  await page.goto(verifyLink)
  await page.waitForLoadState('networkidle')

  // Ensure an active session via explicit login.
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Senha').fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL('**/')

  // --- enable 2FA in settings ----------------------------------------------
  await page.goto('/settings')
  await expect(page.getByText('Verificação em duas etapas (2FA)')).toBeVisible()
  await page.getByRole('button', { name: 'Ativar' }).click()

  // The account already has a credential password → the dialog asks to confirm
  // it before issuing the TOTP secret.
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Senha').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Continuar' }).click()

  // Reveal the manual-entry secret and read it.
  await dialog.getByText(/Insira a chave manualmente/i).click()
  const secretText = await dialog.locator('code').innerText()
  const secret = extractSecret(secretText)
  expect(secret.length).toBeGreaterThan(0)

  // Enter a generated TOTP code into the 6-slot OTP input.
  const code = authenticator.generate(secret)
  await dialog.getByRole('textbox').first().fill(code)
  await dialog.getByRole('button', { name: /Verificar e ativar 2FA/i }).click()

  // Backup codes step confirms 2FA is now active.
  await expect(dialog.getByText(/códigos de backup/i)).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvei os códigos' }).click()

  // --- log out --------------------------------------------------------------
  await page.getByRole('button', { name: 'Menu do usuário' }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await expect(page.getByRole('link', { name: 'Entrar' }).first()).toBeVisible()

  // --- log in again → 2FA challenge ----------------------------------------
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Senha').fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()

  // twoFactorClient redirects to the dedicated /two-factor page. The page
  // title is a card title (div), so match by its description text.
  await page.waitForURL('**/two-factor**')
  await expect(
    page.getByText(/código de 6 dígitos do seu app autenticador/i),
  ).toBeVisible()

  // Generate a fresh code (the previous one may have rotated) and submit.
  const loginCode = authenticator.generate(secret)
  await page.getByRole('textbox').first().fill(loginCode)
  await page.getByRole('button', { name: 'Verificar' }).click()

  // Lands back on the home page, authenticated.
  await page.waitForURL('**/')
  await expect(
    page.getByRole('heading', { name: 'Posts recentes' }),
  ).toBeVisible()
})
