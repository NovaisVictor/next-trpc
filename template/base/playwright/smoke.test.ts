import { expect, test } from '@playwright/test'
import { emailPasswordEnabled } from './support/email-password'

test.setTimeout(35e3)

test('home renders without error', async ({ page }) => {
  await page.goto('/')

  // The post list heading is a real <h1> and always present on the home page.
  await expect(
    page.getByRole('heading', { name: 'Posts recentes' }),
  ).toBeVisible()
})

test('login page renders', async ({ page }) => {
  await page.goto('/login')

  // The email field and the page itself render in every combo.
  await expect(page.getByLabel('Email')).toBeVisible()

  // The password form only authenticates when email + password is enabled.
  if (await emailPasswordEnabled(page)) {
    // Card titles render as <div>, so assert by visible text rather than role.
    await expect(page.getByText('Use seu email e senha.')).toBeVisible()
    await expect(page.getByLabel('Senha')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  }
})

test('signup page renders', async ({ page }) => {
  await page.goto('/signup')

  await expect(page.getByLabel('Nome')).toBeVisible()
  await expect(page.getByLabel('Email')).toBeVisible()

  if (await emailPasswordEnabled(page)) {
    await expect(page.getByText('Cadastre-se com email + senha.')).toBeVisible()
    await expect(page.getByLabel('Senha')).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Criar conta' }),
    ).toBeVisible()
  }
})
