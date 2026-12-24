import { test, expect } from '@playwright/test'
import { BRAND } from '../src/lib/config/brand'
import { PILOT_BASELINE_LABELS } from '../src/lib/constants/labels'
import { findAdminNavLink } from './helpers'

// storageState from playwright.config handles staff auth

const SCREENS = [
  '',
  '/inbox',
  '/people',
  '/numbers',
  '/impact',
  '/presentations',
  '/product',
  '/records',
  '/health',
]

test.describe('Back office (/manage)', () => {
  test('every screen opens with its own heading', async ({ page }) => {
    for (const screen of SCREENS) {
      const response = await page.goto(`/manage${screen}`)
      expect({ screen, status: response?.status() }).toEqual({ screen, status: 200 })
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
    }
  })

  test('is reachable from the account menu', async ({ page }) => {
    await page.goto('/')
    const link = await findAdminNavLink(page, '/manage')
    await link.click()
    await page.waitForURL('**/manage', { timeout: 10_000 })
  })

  test('the old addresses still lead somewhere', async ({ page }) => {
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/manage\/people$/)
    await page.goto('/audit')
    await expect(page).toHaveURL(/\/manage\/records$/)
  })

  test('names the team without showing anyone a login code', async ({ page }) => {
    // A staff code is the credential: it signs in with no password.
    await page.goto('/manage/people')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('body')).not.toContainText(
      new RegExp(`${BRAND.codePrefix}[A-Z0-9]{4,}`),
    )
  })

  test('refuses an invitation without a name', async ({ page }) => {
    await page.goto('/manage/people')
    await page.getByText('Jemanden einladen').click()
    await expect(page.locator('#invite-name')).toBeVisible()
    await page.getByRole('button', { name: 'Einladen', exact: true }).click()
    await expect(page.locator('#invite-name:invalid')).toHaveCount(1)
  })

  test('the date picker hands the pilot date to the form', async ({ page }) => {
    await page.goto('/manage/impact')
    const date = page.locator('#pilotStartDate')
    if (!(await date.isVisible())) {
      await page.getByText(PILOT_BASELINE_LABELS.sectionTitle).click()
    }
    await date.fill('2026-10-15')
    expect(
      await date.evaluate((input) =>
        new FormData((input as HTMLInputElement).form!).get('pilotStartDate'),
      ),
    ).toBe('2026-10-15')
  })
})

test.describe('A presentation, sent by link', () => {
  test('opens without an account, takes a question, and ends when blocked', async ({
    page,
    context,
    browser,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const recipient = `Gemeinde E2E ${Date.now()}`
    await page.goto('/manage/presentations')
    await page.getByLabel('Für wen').fill(recipient)
    await page.getByRole('button', { name: 'Erstellen' }).click()
    const row = page.getByRole('listitem').filter({ hasText: recipient })
    await expect(row).toBeVisible({ timeout: 15_000 })
    await row.getByRole('button', { name: /Link kopieren/ }).click()
    await expect(row.getByText('Kopiert')).toBeVisible()
    const url = await page.evaluate(() => navigator.clipboard.readText())

    const guest = await (
      await browser.newContext({ storageState: { cookies: [], origins: [] } })
    ).newPage()
    const address = new URL(url).pathname
    await guest.goto(address)
    await expect(guest.getByText(`Für ${recipient}`)).toBeVisible({ timeout: 15_000 })
    await guest.getByLabel('Ihre Frage').fill('Wie lange dauert ein Pilot?')
    await guest.getByLabel('E-Mail für die Antwort').fill('e2e@example.org')
    await guest.getByRole('button', { name: 'Frage senden' }).click()
    await expect(guest.getByText('Ihre Frage ist angekommen')).toBeVisible({ timeout: 15_000 })

    await page.goto('/manage/inbox')
    await expect(page.getByText(recipient).first()).toBeVisible({ timeout: 15_000 })

    await page.goto('/manage/presentations')
    await page
      .getByRole('listitem')
      .filter({ hasText: recipient })
      .getByRole('button', { name: /Sperren/ })
      .click()
    await expect(page.getByRole('listitem').filter({ hasText: recipient })).toHaveCount(0, {
      timeout: 15_000,
    })
    await guest.goto(address)
    await expect(guest.getByRole('heading', { name: /Seite nicht gefunden/i })).toBeVisible()
    await guest.context().close()
  })
})
