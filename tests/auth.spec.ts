import { expect, test, type Page } from '@playwright/test'
import { authLabelsFor } from '@bitbaum/accountkit/auth'
import { FORGOT_PASSWORD_LABELS } from '../src/lib/constants/labels'
import { createTranslator } from '../src/lib/i18n'
import { expectSignInForm } from './helpers'
import { E2E_ADMIN, E2E_PASSWORD, SIGNED_OUT, statePath } from './people'

/** The sign-in that is live: AccountKit's screens and sessions. */
const WORDS = authLabelsFor('de')
const EIGHT_HOURS = 8 * 60 * 60 * 1000

const session = (page: Page) =>
  page.evaluate(async () => (await fetch('/api/auth/get-session')).json())

async function submitSignIn(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.waitForLoadState('networkidle')
  await page.locator('#acct-email').fill(email)
  await page.locator('#acct-password').fill(password)
  await page.getByRole('button', { name: WORDS.signIn, exact: true }).click()
}

test.describe('Signed out', () => {
  test.use({ storageState: SIGNED_OUT, locale: 'de-CH' })

  test('a colleague signs in and stays signed in, for eight idle hours', async ({ page }) => {
    await submitSignIn(page, E2E_ADMIN.email, E2E_PASSWORD)
    await page.waitForURL((url) => url.pathname === '/', { timeout: 30_000 })
    await page.goto('/residents')
    await expect(page).toHaveURL(/\/residents/)

    const { user, session: opened } = await session(page)
    expect(user.email).toBe(E2E_ADMIN.email)
    const lifetime = new Date(opened.expiresAt).getTime() - Date.now()
    expect(Math.abs(lifetime - EIGHT_HOURS)).toBeLessThan(10 * 60 * 1000)
  })

  test('a wrong password and an unknown address get the same answer', async ({ page }) => {
    for (const email of [E2E_ADMIN.email, 'nobody@example.test']) {
      await submitSignIn(page, email, 'not the password')
      await expect(page.getByText(WORDS.errors.INVALID_EMAIL_OR_PASSWORD!)).toBeVisible({
        timeout: 15_000,
      })
      expect(await session(page)).toBeNull()
    }
  })

  test('login leads to registering, and offers no code door', async ({ page }) => {
    await page.goto('/login')
    await expectSignInForm(page)
    await expect(page.getByText('Zugangscode')).toHaveCount(0)
    await page.getByRole('link', { name: 'Konto erstellen' }).click()
    await page.waitForURL(/\/register$/)
    await expect(page.locator('input[type="email"]')).toBeVisible()
    await expect(page.locator('input[type="password"]').first()).toBeVisible()
  })

  test('without a mail service, forgot-password says how else to get in', async ({ page }) => {
    await page.goto('/forgot-password')
    await expect(page.getByText(FORGOT_PASSWORD_LABELS.unavailable)).toBeVisible()
    await expect(page.getByRole('link', { name: FORGOT_PASSWORD_LABELS.backToLogin })).toBeVisible()
  })

  test('an old reset link arrives where the new password is set', async ({ page }) => {
    await page.goto('/reset-password?token=synthetic')
    await expect(page).toHaveURL(/\/login\?token=synthetic/)
  })

  test('a claim link that names nobody says so', async ({ page }) => {
    await page.goto('/claim?token=no-such-link')
    await expect(page.getByText(createTranslator('de')('claim.invalid'))).toBeVisible()
    await expect(page.locator('input[type="password"]')).toHaveCount(0)
  })

  for (const width of [320, 390]) {
    test(`the account pages do not scroll sideways at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      for (const route of ['/login', '/register', '/forgot-password']) {
        await page.goto(route)
        await page.waitForLoadState('networkidle')
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        )
        expect(overflow, route).toBeLessThanOrEqual(0)
      }
    })
  }
})

test.describe('Signed in', () => {
  test.use({ storageState: statePath('staff') })

  test('the account page has passkeys and a second factor, and no delete button', async ({
    page,
  }) => {
    await page.goto('/konto')
    for (const title of [WORDS.account.passkeys, WORDS.account.twoFactor]) {
      await expect(page.getByText(title, { exact: true }).first()).toBeVisible({ timeout: 15_000 })
    }
    // Names live on the product's own rows, and nobody deletes their own login.
    await expect(page.locator('#acct-display-name')).toHaveCount(0)
    await expect(page.getByRole('button', { name: WORDS.account.delete, exact: true })).toHaveCount(
      0,
    )
  })
})
