import { execSync } from 'node:child_process'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { beatsOf } from '@bitbaum/sitekit/guide'
import { GUIDES } from '../../src/lib/simulation/guides'
import { isPhoneStep } from '../../src/lib/simulation/work-pages'

/**
 * Every walkthrough of /demo, from the role's door to the last card, on a
 * phone: each step opens its page, the light rests on something that is there
 * for every sentence, and the answer at the end arrives. A moved page or a renamed part fails here instead
 * of in front of a customer.
 *
 * After `start.spec.ts` and apart from it: this fills the database with the
 * invented world, and a demo password puts the demo in front of /register.
 * PHOTOS=<dir> also keeps a picture of every step, PHONE=0 shows a desktop.
 * SHOTS=<dir> makes the website's pictures (scripts/media/README.md).
 */
const { DEMO_ACCESS_CODE = '', PHOTOS, SHOTS, PHONE } = process.env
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

/** The browser refuses a picture while a page is just being replaced: ask again. */
async function picture(page: Page, path: string) {
  await expect(async () => {
    await page.screenshot({ path })
  }).toPass({ timeout: 15_000 })
}

async function photo(page: Page, name: string) {
  if (!PHOTOS) return
  await page.waitForTimeout(700)
  await picture(page, `${PHOTOS}/${name}-${phone ? 390 : 1440}.png`)
}

/** The demo is for looking at the product: on a phone the words stay small. */
async function leavesThePage(page: Page, card: Locator, what: string) {
  if (!phone) return
  const high = (await card.locator('.sk-film-glass').boundingBox())?.height ?? Infinity
  const share = high / (page.viewportSize()?.height ?? 1)
  expect(share, `${what}: the card's share of the screen`).toBeLessThan(0.3)
}

async function enter(page: Page, role: string) {
  // The development server's own badge lies over the buttons; the product has none.
  await page.addInitScript(() => {
    const style = document.createElement('style')
    style.textContent = 'nextjs-portal { display: none }'
    document.addEventListener('DOMContentLoaded', () => document.head.append(style))
  })
  await page.goto(`/demo?rolle=${role}`)
  await page.locator('#demo-code').fill(DEMO_ACCESS_CODE)
  await page.getByRole('button', { name: 'Öffnen' }).click()
  await photo(page, `${role}-0-door`)
  await page
    .locator('form', { has: page.locator(`input[value="${role}"]`) })
    .getByRole('button')
    .click()
}

/** The light rests on this part, or on its step's whole part, and above the words. */
async function inTheLight(page: Page, spots: string[], what: string) {
  await expect(async () => {
    const [light, words] = await Promise.all([
      page.locator('.sk-film-light').boundingBox(),
      page.locator('.sk-film-glass').boundingBox(),
    ])
    const parts = await Promise.all(
      // A close-up may be missing on a day without such work: then the whole part is lit.
      spots.map(async (spot) => {
        const part = page.locator(`[data-guide~="${spot}"]:visible`).first()
        return (await part.count()) > 0 ? part.boundingBox() : null
      }),
    )
    const lit = parts.some(
      (part) =>
        part &&
        light &&
        words &&
        light.height > 30 &&
        Math.abs(light.x + 8 - Math.max(part.x, 12)) < 3 &&
        (light.y + light.height <= words.y + 2 || light.x + light.width <= words.x + 2) &&
        // It begins where the part does, or stands in the middle of a tall one.
        light.y + 8 > part.y - 3 &&
        light.y + 8 < part.y + Math.max(part.height - 60, 8),
    )
    expect(lit, `${what}: ${spots.join(' or ')}`).toBe(true)
  }).toPass({ timeout: 10_000 })
}

/** The product alone, as somebody at work sees it: a phone for the client, a desk for the team. */
async function shot(page: Page, name: string, step: { path: string; spot: string }) {
  const small = isPhoneStep(step)
  // The desk run also makes the pictures that only exist as a phone.
  if (!SHOTS || (phone && small)) return
  const before = page.viewportSize()
  await page.setViewportSize(
    phone || small ? { width: 390, height: small ? 700 : 560 } : { width: 1100, height: 720 },
  )
  const style = await page.addStyleTag({
    content:
      'nextjs-portal, [data-presenter] { display: none !important } :root { --shell-top: 0px !important } ',
  })
  await page.waitForTimeout(700)
  // From the top where that shows the part too; otherwise the part leads.
  await page
    .locator(`[data-guide~="${step.spot}"]:visible`)
    .first()
    .evaluate((part) => {
      const from = part.getBoundingClientRect().top + window.scrollY
      if (from < window.innerHeight * 0.55) window.scrollTo(0, 0)
    })
  await page.waitForTimeout(300)
  await picture(page, `${SHOTS}/${name}${phone ? '-phone' : ''}.png`)
  await style.evaluate((element) => (element as Element).remove())
  if (before) await page.setViewportSize(before)
}

for (const [role, guide] of Object.entries(GUIDES)) {
  test(`the walkthrough «${role}» reaches its end`, async ({ page }) => {
    const complaints: string[] = []
    page.on('console', (message) => {
      if (/hydrat/i.test(message.text())) complaints.push(message.text().slice(0, 200))
    })
    await enter(page, role)

    const card = page.getByTestId('guide')
    await expect(card).toContainText(guide.problem)
    await leavesThePage(page, card, `${role} 0`)
    await photo(page, `${role}-0`)
    const voice = page.waitForResponse((response) => response.url().includes('/demo-voice/'))
    await card.getByRole('button', { name: 'Mit Ton' }).click()
    expect((await voice).ok()).toBe(true)
    // Paused, it goes line by line, and as far as somebody presses.
    await card.getByRole('button', { name: 'Anhalten' }).click()

    for (const [index, step] of guide.steps.entries()) {
      await page.waitForURL(
        (url) => url.pathname + (step.path.includes('?') ? url.search : '') === step.path,
      )
      const beats = beatsOf(step)
      for (const [line, beat] of beats.entries()) {
        const what = `${role} ${index + 1}.${line}`
        await expect(card, what).toHaveAttribute('data-line', String(line))
        await expect(card).toContainText(beat.say)
        await inTheLight(page, [beat.spot, step.spot], what)
        await leavesThePage(page, card, what)
        await photo(page, `${role}-${index + 1}-${line}`)
        // The next meeting is the point of this step, and it is in the future.
        if (role === 'tandem' && index === 0 && line === 0)
          await expect(page.locator('[data-guide="pair"]')).toContainText('Bibliothek Altstetten')
        if (line === 0 && guide.role) await shot(page, `${role}-${index + 1}`, step)
        const last = index + 1 === guide.steps.length && line + 1 === beats.length
        await card.getByRole('button', { name: last ? 'Fertig' : 'Weiter', exact: true }).click()
      }
    }

    await card.getByRole('button', { name: 'Zum Teil' }).click()
    await photo(page, `${role}-end`)
    await card.getByRole('button', { name: 'Antwort senden' }).click()
    await expect(card.getByRole('status')).toContainText('angekommen')
    await card.getByRole('button', { name: 'Selbst umsehen' }).click()
    await expect(card).toHaveCount(0)
    expect(complaints).toEqual([])
  })
}

test('left alone, the film plays to the next page by itself and gives way to a touch', async ({
  page,
}) => {
  await enter(page, 'jobcoach')
  const film = page.getByTestId('guide')
  await film.getByRole('button', { name: 'Ohne Ton' }).click()
  await page.waitForURL('**/opportunities/suggestions', { timeout: 45_000 })
  await expect(film).toHaveAttribute('data-line', '1')
  await page.mouse.move(200, 200)
  await page.mouse.wheel(0, 300)
  await film.getByRole('button', { name: 'Zurück zum Rundgang' }).click()
  await expect(film).toHaveAttribute('data-mode', 'play')
})

test('the next step follows a jobcoach from page to page and nothing gets lost', async ({
  page,
}) => {
  await enter(page, 'jobcoach')
  await page.getByTestId('guide').getByRole('button', { name: 'Lieber selbst umsehen' }).click()
  const first = page.getByTestId('next-step')
  const what = await first.getByRole('heading', { level: 2 }).innerText()
  await first.getByRole('link', { name: /Jetzt erledigen|Alles dazu ansehen/ }).click()

  // The page it leads to says what to do there.
  const bar = page.getByTestId('next-bar')
  await expect(bar).toContainText('Hier zu tun')
  await expect(bar).toContainText(what)
  await photo(page, 'bar-1-here')

  // «Später» lets the thread go on to the next thing …
  await bar.getByText('Später', { exact: true }).click()
  await photo(page, 'bar-2-later')
  await bar.getByRole('button', { name: 'Morgen' }).click()
  await expect(bar).not.toContainText(what)
  await expect(page.getByRole('button', { name: 'Morgen' })).toBeHidden()
  await photo(page, 'bar-3-next')

  // … and keeps the step, to be taken back.
  await page.goto('/')
  await page.getByText('Zurückgestellt (1)').click()
  await photo(page, 'bar-4-aside')
  await page.getByRole('button', { name: 'Doch heute' }).click()
  await expect(page.getByText('Zurückgestellt (1)')).toBeHidden()
  await expect(first.getByRole('heading', { level: 2 })).toHaveText(what)

  // Answering somebody finishes the step, and the page says so.
  const request = page.locator('a[href^="/opportunities/"]', { hasText: 'antworten' }).first()
  await request.click()
  await expect(bar).toContainText('Hier zu tun')
  // The answer is already written, in German and in the client's language.
  const answer = page.getByRole('textbox', { name: 'Ihr Text' }).first()
  await expect(answer).toHaveValue(/^Guten Tag [\s\S]*Ich kümmere mich darum/)
  await photo(page, 'bar-5-prepared')
  await page.getByRole('button', { name: 'Senden', exact: true }).first().click()
  await expect(page.getByText(/^Gesendet an /)).toBeVisible()
  await expect(bar).toContainText('Erledigt:')
  await expect(bar).toBeInViewport({ ratio: 1 })
  await expect(bar).not.toContainText('Hier zu tun')
  await photo(page, 'bar-6-done')

  // The next piece of the same work is ready: the letter to the employer.
  await expect(page.getByText('E-Mail ist vorbereitet').first()).toBeVisible()
})
