import { test, expect, type Page } from '@playwright/test'

// storageState from playwright.config handles staff auth

// The status filter is THE FilterBar (src/components/lists/FilterBar.tsx): a
// labelled region whose chips are links in a group named after the facet.
function statusChips(page: Page) {
  return page.getByRole('region', { name: 'Filter' }).getByRole('group', { name: 'Status' })
}

test.describe('Placement list and management', () => {
  test('placements page loads with stats and tabs', async ({ page }) => {
    await page.goto('/placements')

    // Page heading
    await expect(page.locator('h1, h2').first()).toContainText(/Platzierung/i)

    // Status filter chips: links that change the URL, the current one marked.
    const chips = statusChips(page)
    await expect(chips).toBeVisible()
    await expect(chips.getByRole('link', { name: /^Aktiv/ })).toHaveAttribute(
      'aria-current',
      'true',
    )

    // "New placement" link should go to matching
    await expect(
      page.getByRole('link', { name: /Neue Platzierung|Matching/i }).first(),
    ).toBeVisible()
  })

  test('placement tabs filter correctly', async ({ page }) => {
    await page.goto('/placements')

    // The chip is a plain link (the bar needs no JavaScript), so follow its
    // href rather than racing a cold dev server's hydration with a click.
    const alle = statusChips(page).getByRole('link', { name: /^Alle/ })
    const href = await alle.getAttribute('href')
    expect(href).toMatch(/[?&]status=all\b/)
    await page.goto(href!)
    await expect(statusChips(page).getByRole('link', { name: /^Alle/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(page.locator('h1, h2').first()).toContainText(/Platzierung/i)
  })

  test('placement rows show resident and unit info', async ({ page }) => {
    await page.goto('/placements?status=all')
    await page.waitForLoadState('networkidle')

    // Wait for the page heading to confirm load
    await expect(page.locator('h1, h2').first()).toContainText(/Platzierung/i)
    await expect(statusChips(page)).toBeVisible()

    // Either placement rows (resident and unit links) or the empty state.
    const rows = page.locator('main a[href*="/residents/"]')
    const emptyState = page.getByText(/^Keine Platzierungen/)
    await expect(rows.first().or(emptyState)).toBeVisible()
    if ((await rows.count()) > 0) {
      await expect(page.locator('main a[href*="/housing/"]').first()).toBeVisible()
    }
  })
})

test.describe('Satisfaction check-in flow', () => {
  test('check-in page loads with form elements', async ({ page }) => {
    // Try to find a placement with a check-in link
    await page.goto('/placements')
    await page.waitForLoadState('networkidle')

    const checkinLink = page.locator('a[href*="/checkin"]').first()
    const hasCheckin = await checkinLink.isVisible({ timeout: 10000 }).catch(() => false)

    if (hasCheckin) {
      // Navigate directly to avoid click interception by overlapping elements
      const href = await checkinLink.getAttribute('href')
      if (!href) return
      await page.goto(href)
      await page.waitForLoadState('networkidle')

      // Check-in form should show
      await expect(page.locator('h1, h2').first()).toBeVisible()

      // Satisfaction rating uses hidden radio buttons (sr-only) with emoji display
      // Check for attached radios (not visible, since they use sr-only class)
      const radioCount = await page.locator('input[name="overallSatisfaction"]').count()
      const hasForm = await page
        .locator('form')
        .first()
        .isVisible()
        .catch(() => false)

      expect(radioCount > 0 || hasForm).toBe(true)

      // Submit and cancel buttons
      await expect(page.getByRole('button', { name: /Speichern|Check-in/i })).toBeVisible()
    }
    // If no placements exist, test passes
  })
})
