import type { Browser, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { waitForLink } from './support/dev-mailbox'
import { emailPasswordEnabled } from './support/email-password'
import { waitForInviteLink } from './support/org-mailbox'
import { dismissPasskeyPrompt } from './support/passkey-prompt'

/**
 * End-to-end coverage of the organization extra's UI:
 *   owner signup/verify → create org → switcher shows it → invite a member →
 *   capture the [org-invite] link → (second browser context) invitee
 *   signup/verify → open the invite → accept → owner sees the new member.
 *
 * Runs serially: the invite link produced in the create/invite block is
 * consumed by the accept block.
 */

test.describe.configure({ mode: 'serial' })

const PASSWORD = 'sup3r-secret-pw'

async function signUp(
  page: Page,
  user: { name: string; email: string; password: string },
) {
  await page.goto('/signup')
  await page.getByLabel('Nome').fill(user.name)
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Senha').fill(user.password)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByText(/Conta criada/i)).toBeVisible()
}

async function verify(page: Page, email: string) {
  const verifyLink = await waitForLink('verify-email', email)
  await page.goto(verifyLink)
  await page.waitForLoadState('networkidle')
}

async function loginWithPassword(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL('**/')
}

/**
 * Detects whether the OrgSwitcher is mounted in the header. The whole file is
 * skipped in combos without the organization extra (the switcher never renders)
 * and in passwordless combos (no credential flow to drive).
 */
async function orgSwitcherPresent(page: Page): Promise<boolean> {
  await page.goto('/')
  const trigger = page.getByRole('button', { name: 'Criar organização' })
  try {
    await trigger.waitFor({ state: 'visible', timeout: 5000 })
    return true
  } catch {
    return false
  }
}

const ownerEmail = `org-owner-${Date.now()}@example.com`
const memberEmail = `member-${Date.now()}@example.com`
const ORG_NAME = `Acme ${Date.now()}`
let inviteLink = ''

test.beforeEach(async ({ page }) => {
  test.skip(
    !(await emailPasswordEnabled(page)),
    'email + password auth is disabled in this combo (passwordless)',
  )
})

test('owner: signup, create organization, invite member', async ({ page }) => {
  await signUp(page, {
    name: 'Org Owner',
    email: ownerEmail,
    password: PASSWORD,
  })
  await verify(page, ownerEmail)
  await loginWithPassword(page, ownerEmail, PASSWORD)
  await dismissPasskeyPrompt(page)

  test.skip(
    !(await orgSwitcherPresent(page)),
    'organization switcher is not present in this build',
  )

  // Create the organization via the header switcher CTA.
  await page.getByRole('button', { name: 'Criar organização' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome').fill(ORG_NAME)
  await dialog.getByRole('button', { name: 'Criar organização' }).click()

  // The switcher button carries an aria-label ("Trocar organização") and shows
  // the active organization name as its text content. Assert on the text.
  await expect(
    page.getByRole('button', { name: 'Trocar organização' }),
  ).toContainText(ORG_NAME, { timeout: 10000 })

  // Invite the member from the settings members section.
  await page.goto('/settings')
  await dismissPasskeyPrompt(page)
  await expect(page.getByText(`Pessoas com acesso a ${ORG_NAME}`)).toBeVisible()
  await page.getByLabel('Convidar por email').fill(memberEmail)
  await page.getByRole('button', { name: 'Convidar' }).click()
  await expect(page.getByText('Convite enviado.')).toBeVisible()

  inviteLink = await waitForInviteLink(memberEmail)
  expect(inviteLink).toContain('/invite/')
})

test('invitee: signup, accept invitation, owner sees member', async ({
  browser,
  page,
}) => {
  test.skip(!inviteLink, 'no invite link produced by the previous test')

  // Invitee uses a separate context so its session never collides with the
  // owner's. Sign up + verify, then accept the invite.
  const inviteeContext = await (browser as Browser).newContext()
  const inviteePage = await inviteeContext.newPage()
  try {
    await signUp(inviteePage, {
      name: 'Org Member',
      email: memberEmail,
      password: PASSWORD,
    })
    await verify(inviteePage, memberEmail)
    await loginWithPassword(inviteePage, memberEmail, PASSWORD)
    await dismissPasskeyPrompt(inviteePage)

    await inviteePage.goto(inviteLink)
    await inviteePage.getByRole('button', { name: 'Aceitar' }).click()
    await expect(inviteePage.getByText(/Convite aceito/i)).toBeVisible({
      timeout: 10000,
    })
  } finally {
    await inviteeContext.close()
  }

  // Back in the owner context: a fresh login starts with no active
  // organization, so re-select it from the switcher before reading the roster.
  await loginWithPassword(page, ownerEmail, PASSWORD)
  await dismissPasskeyPrompt(page)

  // The org list loads asynchronously after login; the switcher briefly shows
  // the "Criar organização" CTA until it resolves. Poll a reload until the
  // dropdown trigger appears, then pick the organization.
  const switcherTrigger = page.getByRole('button', {
    name: 'Trocar organização',
  })
  await expect(async () => {
    await page.reload()
    await dismissPasskeyPrompt(page)
    await expect(switcherTrigger).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 30000 })

  await switcherTrigger.click()
  await page.getByRole('menuitem', { name: ORG_NAME }).click()
  await expect(switcherTrigger).toContainText(ORG_NAME, { timeout: 10000 })

  await page.goto('/settings')
  await dismissPasskeyPrompt(page)
  // The member now appears in the roster.
  await expect(page.getByText(memberEmail)).toBeVisible({ timeout: 10000 })
})
