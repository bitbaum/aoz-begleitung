import { execSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { GUIDES } from '../../src/lib/simulation/guides'

/**
 * Every walkthrough of /demo, from the role's door to the last card, on a
 * phone: each step opens its page, points at something that is there, and the
 * answer at the end arrives. A moved page or a renamed part fails here instead
 * of in front of a customer.
 *
 * After `start.spec.ts` and apart from it: this fills the database with the
 * invented world, and a demo password puts the demo in front of /register.
 * PHOTOS=<dir> also keeps a picture of every step, PHONE=0 shows a desktop.
 */
const { DEMO_ACCESS_CODE = '', PHOTOS, PHONE } = process.env
const phone = PHONE !== '0'

test.use({
  storageState: { cookies: [], origins: [] },
  viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  locale: 'de-CH',
})

test.beforeAll(() => {
  // First as it was a month ago, then again: a refreshed demo is a demo of today.
  for (const SIMULATION_AGE_DAYS of ['30', '0'])
    execSync('pnpm run db:seed:simulation --yes', {
      stdio: 'pipe',
      env: { ...process.env, SIMULATION_AGE_DAYS },
    })
})

async function photo(page: Page, name: string) {
  if (!PHOTOS) return
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${PHOTOS}/${name}-${phone ? 390 : 1440}.png` })
}

for (const [role, guide] of Object.entries(GUIDES)) {
  test(`the walkthrough «${role}» reaches its end`, async ({ page }) => {
    const complaints: string[] = []
    page.on('console', (message) => {
      if (/hydrat/i.test(message.text())) complaints.push(message.text().slice(0, 200))
    })
    await page.goto(`/demo?rolle=${role}`)
    await page.locator('#demo-code').fill(DEMO_ACCESS_CODE)
    await page.getByRole('button', { name: 'Öffnen' }).click()
    await photo(page, `${role}-0-door`)
    await page
      .locator('form', { has: page.locator(`input[value="${role}"]`) })
      .getByRole('button')
      .click()

    const card = page.getByTestId('demo-guide')
    await expect(card).toContainText(guide.problem)
    await photo(page, `${role}-0`)
    const voice = page.waitForResponse((response) => response.url().includes('/demo-voice/'))
    await card.getByRole('button', { name: 'Mit Ton' }).click()
    expect((await voice).ok()).toBe(true)

    for (const [index, step] of guide.steps.entries()) {
      await page.waitForURL((url) => url.pathname === step.path)
      await expect(card).toContainText(step.text)
      const spot = page.locator(`[data-guide="${step.spot}"]:visible`)
      await expect(spot, `${role} ${index + 1}: ${step.spot}`).toBeInViewport()
      // The next meeting is the point of this step, and it is in the future.
      if (step.path === '/freiwillig') await expect(spot).toContainText('Bibliothek Altstetten')
      await expect(spot).toHaveCSS('outline-style', 'solid')
      await photo(page, `${role}-${index + 1}`)
      const last = index + 1 === guide.steps.length
      await card.getByRole('button', { name: last ? 'Fertig' : 'Weiter' }).click()
    }

    await card.getByRole('button', { name: 'Zum Teil' }).click()
    await photo(page, `${role}-9`)
    await card.getByRole('button', { name: 'Antwort senden' }).click()
    await expect(card.getByRole('status')).toContainText('angekommen')
    await card.getByRole('button', { name: 'Selbst umsehen' }).click()
    await expect(card).toBeHidden()
    expect(complaints).toEqual([])
  })
}
