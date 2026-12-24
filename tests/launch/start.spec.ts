import { execSync } from 'node:child_process'
import { expect, test, type Browser, type Page } from '@playwright/test'

/**
 * Day one, on an empty database, with real accounts and no demo data: the
 * first administrator opens their link, invites a job coach, the coach adds a
 * position, a client gets their link, sees the position and says they are
 * interested, and the coach sees that somebody is waiting.
 *
 * Runs with `playwright.launch.config.ts` against its own database.
 */

const PASSWORD = 'Ein-langer-Satz-2026!'
const JOB = 'Mithilfe in der Backstube'

test.use({ storageState: { cookies: [], origins: [] } })

async function person(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'de-CH', // the portal answers in the browser's language
  })
  return context.newPage()
}

/** Take an account over with a personal link, as the person who received it. */
async function claim(page: Page, link: string, email: string) {
  await page.goto(link)
  const address = page.getByLabel(/E-Mail/).first()
  await expect(address).toBeVisible()
  await address.fill(email)
  await page.locator('input[type="password"]').first().fill(PASSWORD)
  await page.locator('form button[type="submit"]').last().click()
  await page.waitForURL((url) => !url.pathname.startsWith('/claim'))
}

function firstAdministratorLink(): string {
  const output = execSync('pnpm run db:seed:admin', {
    env: { ...process.env, ADMIN_NAME: 'Anna Start', ADMIN_EMAIL: 'anna@example.test' },
    encoding: 'utf8',
  })
  const link = output.match(/https?:\/\/\S+\/claim\?token=\S+/)?.[0]
  if (!link) throw new Error(`No link printed:\n${output}`)
  return link
}

test('an empty installation is in use within minutes', async ({ browser }) => {
  test.setTimeout(420_000)
  const admin = await person(browser)
  const coach = await person(browser)
  const client = await person(browser)

  await test.step('the first administrator takes over their account', async () => {
    await claim(admin, firstAdministratorLink(), 'anna@example.test')
    await expect(admin).toHaveURL(/\/$/)
  })

  await test.step('they invite a job coach, who sets a password', async () => {
    await admin.goto('/manage/people')
    const invite = admin.locator('details').filter({ hasText: 'Jemanden einladen' }).first()
    if ((await invite.getAttribute('open')) === null) await invite.locator('summary').click()
    await admin.locator('#invite-name').fill('Marco Neu')
    await admin.locator('#invite-email').fill('marco@example.test')
    await admin.locator('#invite-role').selectOption('JOBCOACH')
    await admin.getByRole('button', { name: 'Einladen', exact: true }).click()
    const link = await admin
      .getByRole('textbox', { name: 'Übernahme-Link: Marco Neu' })
      .inputValue()
    await claim(coach, link, 'marco@example.test')
  })

  await test.step('the coach publishes a position', async () => {
    await coach.goto('/opportunities/new')
    await coach.locator('input[name="title"]').fill(JOB)
    await coach.locator('input[name="organisation"]').fill('Bäckerei Beispiel')
    await coach.locator('textarea[name="description"]').fill('Brote formen und backen.')
    await coach.locator('select[name="permitRequirement"]').selectOption('PERMIT_REQUIRED')
    await coach.getByRole('button', { name: 'Veröffentlichen' }).click()
    await expect(coach.getByRole('heading', { name: JOB })).toBeVisible()
  })

  await test.step('the administrator creates a client and passes on their link', async () => {
    await admin.goto('/residents/new')
    await admin.locator('input[name="code"]').fill('START-001')
    await admin.locator('select[name="ageRange"]').selectOption('ADULT')
    await admin.locator('select[name="gender"]').selectOption('FEMALE')
    await admin.locator('select[name="familyStatus"]').selectOption('SINGLE')
    await admin.getByRole('button', { name: /Matching|Speichern/i }).click()
    await admin.waitForURL(/matching|residents\/(?!new)/)
    await admin.goto('/residents')
    await admin.locator('a[href^="/residents/"]', { hasText: 'START-001' }).first().click()
    await admin.getByRole('button', { name: /Übernahme-Link/ }).click()
    const link = await admin.getByRole('textbox', { name: /^Übernahme-Link/ }).inputValue()
    await claim(client, link, 'klientin@example.test')
    await expect(client).toHaveURL(/\/portal/)
  })

  await test.step('the client sees the position and says they are interested', async () => {
    await client.goto('/portal/opportunities')
    const card = client.locator('li.card', { hasText: JOB })
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: 'Ich habe Interesse' }).click()
    await expect(client).toHaveURL(/ok=interest/)
  })

  await test.step('the coach sees that somebody is waiting', async () => {
    await coach.goto('/opportunities')
    await expect(coach.getByText(/Wartet auf Antwort/).first()).toBeVisible()
  })
})
