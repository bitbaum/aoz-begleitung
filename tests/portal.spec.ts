import { test, expect } from '@playwright/test'
import { portalLocaleCookie } from './helpers'
import { CLIENT_PLACED, CLIENT_UNPLACED, SIGNED_OUT } from './people'

/**
 * The portal, as the client it belongs to. Both clients took their profile
 * over with a personal link in auth.setup.ts; one has a flat, one is waiting.
 */
test.beforeEach(async ({ page }) => {
  await page.context().addCookies([portalLocaleCookie('de')])
})

// =============================================================================
// Auth guard — all portal sub-pages redirect when nobody is signed in
// =============================================================================

test.describe('Portal auth guard', () => {
  test.use({ storageState: SIGNED_OUT })

  for (const path of [
    '/portal/preferences',
    '/portal/transfer',
    '/portal/report',
    '/portal/chores',
  ]) {
    test(`${path} redirects to /login without a session`, async ({ page }) => {
      await page.goto(path)
      // Middleware redirects /portal/* → /portal → /login
      // Use pathname-exact predicate to avoid early match on /portal/sub-page URLs
      await page.waitForURL(
        (url) => {
          const p = new URL(url).pathname
          return p === '/login' || p === '/portal'
        },
        { timeout: 10_000 },
      )
      const url = page.url()
      expect(url).toMatch(/\/(login|portal)(\?.*)?$/)
      expect(url).not.toContain(path)
    })
  }
})

// =============================================================================
// Portal Preferences (/portal/preferences)
// =============================================================================

test.describe('Portal Preferences', () => {
  test.use({ storageState: CLIENT_PLACED })

  test('loads preferences form for placed resident', async ({ page }) => {
    await page.goto('/portal/preferences')

    await expect(page).toHaveURL('/portal/preferences', { timeout: 15_000 })
    // Heading
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
  })

  test('preferences form contains sleep schedule field', async ({ page }) => {
    await page.goto('/portal/preferences')

    // Sleep schedule select (from PreferencesForm)
    await expect(
      page.locator('select[name="sleepSchedule"], input[name="sleepSchedule"]').first(),
    ).toBeVisible({ timeout: 15_000 })
  })

  test('preferences form has a submit button', async ({ page }) => {
    await page.goto('/portal/preferences')

    await expect(page.getByRole('button', { name: /speichern|aktualisieren|senden/i })).toBeVisible(
      { timeout: 15_000 },
    )
  })

  test('back link navigates to portal dashboard', async ({ page }) => {
    await page.goto('/portal/preferences')

    const backLink = page.getByRole('link', { name: /zurück|mein bereich/i }).first()
    await expect(backLink).toBeVisible({ timeout: 15_000 })
    await backLink.click()
    await page.waitForURL('/portal', { timeout: 10_000 })
  })
})

// =============================================================================
// Portal Report (/portal/report)
// =============================================================================

test.describe('Portal Report', () => {
  test.use({ storageState: CLIENT_PLACED })

  test('loads report page for placed resident', async ({ page }) => {
    await page.goto('/portal/report')

    await expect(page).toHaveURL('/portal/report', { timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
  })

  test('always shows emergency contact notice', async ({ page }) => {
    await page.goto('/portal/report')

    // Emergency notice is always present regardless of placement status
    await expect(page.locator('text=/112|Notfall|emergency/i').first()).toBeVisible({
      timeout: 15_000,
    })
  })

  test('shows report form for placed resident', async ({ page }) => {
    await page.goto('/portal/report')

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
    // Category / templates first; the <form> mounts after a category is chosen.
    await expect(page.getByRole('heading', { level: 3 }).first()).toBeVisible({ timeout: 15_000 })
  })
})

// =============================================================================
// Portal Transfer (/portal/transfer)
// =============================================================================

test.describe('Portal Transfer', () => {
  test.use({ storageState: CLIENT_PLACED })

  test('loads transfer page for placed resident', async ({ page }) => {
    await page.goto('/portal/transfer')

    await expect(page).toHaveURL('/portal/transfer', { timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
  })

  test('shows transfer form or pending state for placed resident', async ({ page }) => {
    await page.goto('/portal/transfer')

    // Either the form textarea is shown or the "request submitted" state.
    // PORTAL_LABELS.transfer.pendingTitle === 'Anfrage eingereicht'.
    const hasReasonField = await page
      .locator('#reason')
      .isVisible()
      .catch(() => false)
    const hasPending = await page
      .getByRole('heading', { name: /Anfrage eingereicht/i })
      .isVisible()
      .catch(() => false)

    expect(hasReasonField || hasPending).toBe(true)
  })

  test('transfer form has reason field', async ({ page }) => {
    await page.goto('/portal/transfer')

    // Only if a form is shown (not the "request submitted" state)
    // The reason textarea has id="reason" (no name attribute)
    const hasPending = await page
      .getByRole('heading', { name: /Anfrage eingereicht/i })
      .isVisible()
      .catch(() => false)

    if (!hasPending) {
      await expect(page.locator('#reason')).toBeVisible({ timeout: 10_000 })
    }
  })
})

// =============================================================================
// Portal Chores (/portal/chores)
// =============================================================================

test.describe('Portal Chores', () => {
  test.use({ storageState: CLIENT_PLACED })

  test('loads chores page for placed resident', async ({ page }) => {
    await page.goto('/portal/chores')

    await expect(page).toHaveURL('/portal/chores', { timeout: 15_000 })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
  })

  test('shows create chore button', async ({ page }) => {
    await page.goto('/portal/chores')

    await expect(page.getByRole('link', { name: /neu|erstellen|hinzufügen|\+/i })).toBeVisible({
      timeout: 15_000,
    })
  })

  test('create chore link points to /portal/chores/new', async ({ page }) => {
    await page.goto('/portal/chores')

    const link = page.getByRole('link', { name: /neu|erstellen|hinzufügen|\+/i }).first()
    await expect(link).toHaveAttribute('href', /\/portal\/chores\/new/)
  })
})

// =============================================================================
// Portal navigation
// =============================================================================

test.describe('Portal navigation', () => {
  test.use({ storageState: CLIENT_PLACED })

  test('portal dashboard shows navigation links to key pages', async ({ page }) => {
    await page.goto('/portal')

    await expect(page).toHaveURL('/portal', { timeout: 15_000 })

    // Preferences are a setting, so they live in the account menu.
    await page.locator('button[aria-haspopup="true"]:visible').first().click()
    const prefLink = page.locator('a[href="/portal/preferences"]:visible').first()
    const reportLink = page.locator('a[href="/portal/report"]:visible').first()

    await expect(prefLink).toBeVisible({ timeout: 15_000 })
    await expect(reportLink).toBeVisible({ timeout: 15_000 })
  })

  test('portal pages show back link to dashboard', async ({ page }) => {
    for (const path of ['/portal/preferences', '/portal/report', '/portal/transfer']) {
      await page.goto(path)
      await expect(page).toHaveURL(path, { timeout: 15_000 })

      const backLink = page.getByRole('link', { name: /zurück|mein bereich/i }).first()
      await expect(backLink).toBeVisible({ timeout: 10_000 })
    }
  })
})

// =============================================================================
// A client who has no flat yet
// =============================================================================

test.describe('Portal without a placement', () => {
  test.use({ storageState: CLIENT_UNPLACED })

  for (const path of ['/portal/report', '/portal/transfer', '/portal/chores']) {
    test(`${path} says there is no home yet`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByText(/keine.*unterkunft|kein.*platz|nicht platziert/i)).toBeVisible({
        timeout: 15_000,
      })
    })
  }
})
