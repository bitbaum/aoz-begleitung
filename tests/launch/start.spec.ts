import { execSync } from 'node:child_process'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { either, say, saying } from './words'

/**
 * Day one, on an empty database, with real accounts and no demo data: the
 * first administrator opens their link, invites a job coach, the coach adds a
 * position, a client gets their link, sees the position and says they are
 * interested, and the coach sees that somebody is waiting. Then a volunteer and
 * the client go through a whole tandem, from sign-up to the end of it, and a
 * complaint gets an answer the client is told about.
 *
 * Runs with `playwright.launch.config.ts` against its own database.
 */

/**
 * Who does work and training here. CI walks this day for the default
 * organisation and for `beispiel`, where casework covers it.
 */
const SECOND_ORGANISATION = process.env.NEXT_PUBLIC_BRAND === 'beispiel'
const COACH = SECOND_ORGANISATION
  ? { role: 'SOZIALARBEIT', newcomer: 'LIEGENSCHAFTEN', desk: 'team' }
  : { role: 'JOBCOACH', newcomer: 'SOZIALARBEIT', desk: 'job' }

const PASSWORD = 'Ein-langer-Satz-2026!'
const JOB = 'Mithilfe in der Backstube'

/** What each ticks: a language, a wish and a time in common. */
const TANDEM_CHOICES = {
  volunteer: [
    ['languages', 'de'],
    ['offers', 'CONVERSATION'],
    ['availability', 'WEEKEND'],
  ],
  client: [
    ['languages', 'de'],
    ['wants', 'CONVERSATION'],
    ['availability', 'WEEKEND'],
  ],
} as const

test.use({ storageState: { cookies: [], origins: [] } })

async function person(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'de-CH', // the portal answers in the browser's language
  })
  return context.newPage()
}

/** The start page folds all but the first lists: what is asked for may be one tap further. */
async function expectOnStartPage(what: Locator) {
  await expect(what).toBeAttached()
  await what.evaluate((element) => {
    for (
      let fold = element.closest('details');
      fold;
      fold = fold.parentElement?.closest('details') ?? null
    )
      fold.open = true
  })
  await expect(what).toBeVisible()
}

/** Take an account over with a personal link, as the person who received it. */
async function claim(page: Page, link: string, email: string) {
  await page.goto(link)
  const address = page.locator('input[type="email"]').first()
  // A client is offered the one-tap way first; the address is one tap further.
  const withEmail = page.locator('summary', { hasText: 'Lieber mit E-Mail und Passwort' })
  await expect(address.or(withEmail).filter({ visible: true }).first()).toBeVisible()
  if (await withEmail.isVisible()) await withEmail.click()
  await expect(address).toBeVisible()
  // A robot is faster than the page: what it types before React runs is lost.
  await address.evaluate(async (field) => {
    while (!Object.keys(field).some((key) => key.startsWith('__reactProps'))) {
      await new Promise((ready) => setTimeout(ready, 50))
    }
  })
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
  test.setTimeout(780_000)
  const admin = await person(browser)
  const coach = await person(browser)
  const client = await person(browser)
  const volunteer = await person(browser)

  await test.step('the first administrator takes over their account', async () => {
    await claim(admin, firstAdministratorLink(), 'anna@example.test')
    await expect(admin).toHaveURL(/\/$/)
  })

  await test.step('they invite a job coach, who sets a password', async () => {
    await admin.goto('/manage/people')
    const invite = admin
      .locator('details')
      .filter({ hasText: say('Jemanden einladen') })
      .first()
    if ((await invite.getAttribute('open')) === null) await invite.locator('summary').click()
    await admin.locator('#invite-name').fill('Marco Neu')
    await admin.locator('#invite-email').fill('marco@example.test')
    await admin.locator('#invite-role').selectOption(COACH.role)
    await admin.getByRole('button', { name: say('Einladen'), exact: true }).click()
    const link = await admin
      .getByRole('textbox', { name: `${say('Übernahme-Link')}: Marco Neu` })
      .inputValue()
    await claim(coach, link, 'marco@example.test')
  })

  await test.step('the administrator looks through the coach’s eyes and comes back', async () => {
    await admin.goto('/manage/people')
    await admin.locator('details').filter({ hasText: 'Marco Neu' }).locator('summary').click()
    await admin.getByRole('button', { name: `${say('Ansicht öffnen')}: Marco Neu` }).click()
    await expect(admin.getByText(say('Sie sehen die Ansicht von'))).toBeVisible()
    // The cookie the switch wrote used to be unreadable: the next page asked to sign in.
    await admin.goto('/residents')
    await expect(admin.getByText(say('Sie sehen die Ansicht von'))).toBeVisible()
    await admin
      .getByRole('button', { name: say('Zurück zu meinem Konto') })
      .first()
      .click()
    await expect(admin.getByText(say('Sie sehen die Ansicht von'))).toBeHidden()
    await expect(admin.getByRole('heading', { name: /Anna/ })).toBeVisible()
  })

  await test.step('the coach publishes a position', async () => {
    await coach.goto('/opportunities/new')
    await coach.locator('input[name="title"]').fill(JOB)
    await coach.locator('input[name="organisation"]').fill('Bäckerei Beispiel')
    await coach.locator('textarea[name="description"]').fill('Brote formen und backen.')
    await coach.locator('select[name="permitRequirement"]').selectOption('PERMIT_REQUIRED')
    await coach.getByRole('button', { name: say('Veröffentlichen') }).click()
    await expect(coach.getByRole('heading', { name: JOB })).toBeVisible()
  })

  await test.step('the administrator creates a client and passes on their link', async () => {
    await admin.goto('/residents/new')
    await admin.locator('input[name="code"]').fill('START-001')
    await admin.locator('select[name="ageRange"]').selectOption('ADULT')
    await admin.locator('select[name="gender"]').selectOption('FEMALE')
    await admin.locator('select[name="familyStatus"]').selectOption('SINGLE')
    await admin
      .getByRole('button', { name: say('Weiter: Zimmer finden') })
      .or(admin.getByRole('button', { name: say('Speichern'), exact: true }))
      .first()
      .click()
    await admin.waitForURL(/matching|residents\/(?!new)/)
    await admin.goto('/residents')
    await admin.locator('a[href^="/residents/"]', { hasText: 'START-001' }).first().click()
    await admin.getByRole('button', { name: saying('Übernahme-Link') }).click()
    const link = await admin.getByRole('textbox', { name: saying('Übernahme-Link') }).inputValue()
    await claim(client, link, 'klientin@example.test')
    await expect(client).toHaveURL(/\/portal/)
  })

  await test.step('they load the list they already have, and somebody gets in by scanning', async () => {
    await admin.goto('/residents/import')
    await admin
      .locator('#people-text')
      .fill('Name\tGeburtsdatum\tSprache\nAmina Liste\t12.03.1990\tDari\nOmar Liste\t\t')
    await admin.getByRole('button', { name: say('Liste ansehen') }).click()
    await admin.getByRole('button', { name: say('{0} Personen übernehmen', '2') }).click()
    await admin.getByRole('link', { name: say('Zugänge verteilen') }).click()
    await admin.locator('label', { hasText: 'Amina Liste' }).getByRole('checkbox').check()
    // Read on its way: the browser may have dropped a streamed answer once it is asked for.
    let answer = ''
    await admin.route('**/*', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const response = await route.fetch()
      answer += await response.text()
      return route.fulfill({ response })
    })
    await admin
      .getByRole('button', { name: say('{0} E-Mails senden, {1} Blätter vorbereiten', '0', '1') })
      .click()
    // What the printed code says: the camera would open this address.
    await expect(admin.getByRole('img', { name: 'Amina Liste' })).toBeVisible()
    await admin.unroute('**/*')
    const link = answer.match(/https?:[^"\s]+\/claim\?token=[^"\s\\]+/)?.[0]
    if (!link) throw new Error('The sheet carries no link')

    const amina = await person(browser)
    await amina.goto(link)
    await amina.getByRole('button', { name: 'Auf diesem Gerät öffnen' }).click()
    await amina.waitForURL(/\/portal/)
    // Still signed in the next time, and nobody else gets in with the same sheet.
    await amina.goto('/portal/arbeit')
    await expect(amina.getByRole('heading', { level: 1 })).toBeVisible()
    const stranger = await person(browser)
    await stranger.goto(link)
    await expect(stranger.getByRole('button', { name: 'Auf diesem Gerät öffnen' })).toHaveCount(0)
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
    await expect(coach.getByText(saying('Wartet auf Antwort')).first()).toBeVisible()
  })

  await test.step('the client says what they want; the coach helps and writes to them', async () => {
    await client.goto('/portal')
    const goals = client.locator('#goals')
    await goals.getByRole('checkbox', { name: 'Arbeit finden' }).check()
    await goals.getByRole('button', { name: 'Speichern' }).click()
    await expect(goals.getByRole('link', { name: /Arbeit finden/ })).toBeVisible()

    await coach.goto('/residents?seat=all&goal=WORK')
    await coach.locator('a[href^="/residents/"]', { hasText: 'START-001' }).first().click()
    await coach.getByRole('button', { name: say('Ich kümmere mich') }).click()
    await expect(coach.getByText(say('{0} hilft dabei', 'Marco Neu'))).toBeVisible()
    await coach.getByRole('link', { name: say('Nachricht'), exact: true }).click()
    const room = coach.locator('.chat-room')
    await room.getByRole('textbox').fill('Haben Sie am Montag Zeit?')
    await room.getByRole('button', { name: either('Senden') }).click()
    await expect(room.getByText('Haben Sie am Montag Zeit?')).toHaveCount(1)

    await client.goto('/portal')
    await expect(client.locator('#goals').getByText(/hilft/)).toBeVisible()
    // Casework and work in one person: one conversation, not a second one.
    if (COACH.desk === 'team') {
      await client.goto('/portal/messages/team')
    } else {
      await client.goto('/portal/messages')
      await client.locator('a[href="/portal/messages/job"]').click()
    }
    await expect(client.getByText('Haben Sie am Montag Zeit?')).toBeVisible()
  })

  await test.step('the administrator is a client too, and helps themselves', async () => {
    await admin.goto('/konto')
    await admin.locator('input[name="name"]').fill('Anna Beides')
    await admin
      .getByRole('button', { name: say('Speichern'), exact: true })
      .first()
      .click()
    await expect(admin.getByText(say('Gespeichert.')).first()).toBeVisible()
    await admin.reload()
    await admin.getByRole('button', { name: saying('Als {0} beginnen') }).click()
    await admin.waitForURL(/\/portal/)
    const goals = admin.locator('#goals')
    await goals.getByRole('checkbox', { name: 'Eine Ausbildung machen' }).check()
    await goals.getByRole('button', { name: 'Speichern' }).click()
    await expect(goals.getByRole('link', { name: /Ausbildung/ })).toBeVisible()

    await admin.goto('/residents?seat=all&goal=TRAINING')
    await admin.locator('a[href^="/residents/"]', { hasText: 'Anna Beides' }).first().click()
    await admin.getByRole('button', { name: say('Ich kümmere mich') }).click()
    await expect(admin.getByText(say('{0} hilft dabei', 'Anna Beides'))).toBeVisible()
    await admin.goto('/portal')
    await expect(admin.locator('#goals').getByText('Anna Beides hilft')).toBeVisible()
  })

  await test.step('somebody registers by themselves, and joins the team with that account', async () => {
    const newcomer = await person(browser)
    await newcomer.goto('/login')
    await newcomer.locator('a[href$="/register"]').first().click()
    await newcomer.waitForURL(/\/register$/)
    await newcomer.locator('input[type="email"]').fill('nora@example.test')
    await newcomer.locator('input[type="password"]').first().fill(PASSWORD)
    await newcomer.getByRole('button', { name: 'Konto erstellen', exact: true }).click()
    await newcomer.waitForURL(/\/start$/)
    await newcomer.getByLabel('Ihr Name').fill('Nora Selbst')
    await newcomer.getByRole('button', { name: 'Meinen Bereich öffnen' }).click()
    await newcomer.waitForURL(/\/portal$/)

    await admin.goto('/manage/people')
    const invite = admin
      .locator('details')
      .filter({ hasText: say('Jemanden einladen') })
      .first()
    if ((await invite.getAttribute('open')) === null) await invite.locator('summary').click()
    await admin.locator('#invite-name').fill('Nora Selbst')
    await admin.locator('#invite-email').fill('nora.team@example.test')
    await admin.locator('#invite-role').selectOption(COACH.newcomer)
    await admin.getByRole('button', { name: say('Einladen'), exact: true }).click()
    const link = await admin
      .getByRole('textbox', { name: `${say('Übernahme-Link')}: Nora Selbst` })
      .inputValue()
    await newcomer.goto(link)
    await newcomer.getByRole('button', { name: either('Zugang übernehmen') }).click()
    await newcomer.waitForURL((url) => url.pathname === '/')
    await expect(newcomer.getByRole('heading', { name: /Nora/, level: 1 })).toBeVisible()
  })

  await test.step('somebody signs up as a tandem partner on the public page', async () => {
    await volunteer.goto('/mitmachen')
    await volunteer.locator('input[name="firstName"]').fill('Lena')
    await volunteer.locator('input[name="lastName"]').fill('Muster')
    await volunteer.locator('input[name="email"]').fill('lena@example.test')
    for (const [name, value] of TANDEM_CHOICES.volunteer) {
      await volunteer.locator(`input[name="${name}"][value="${value}"]`).check()
    }
    await volunteer.locator('input[name="codeOfConduct"]').check()
    await volunteer.locator('form button[type="submit"]').click()
    await expect(volunteer.getByRole('status')).toBeVisible()
  })

  await test.step('the coordination checks them and opens their access', async () => {
    await admin.goto('/')
    await expectOnStartPage(admin.getByText('Lena Muster').first())
    await admin.goto('/tandems')
    await admin.locator('summary', { hasText: 'Lena Muster' }).click()
    const today = new Date().toISOString().slice(0, 10)
    await admin.locator('input[name="introTalkOn"]').fill(today)
    await admin.locator('input[name="codeOfConductSignedOn"]').fill(today)
    await admin.getByRole('button', { name: say('Prüfschritte speichern') }).click()
    await expect(admin.getByText(say('Erstgespräch war: Prüfung abschliessen'))).toBeVisible()
    await admin.getByRole('button', { name: say('Als geprüft markieren') }).click()
    await admin.getByRole('button', { name: say('Aktivieren (Zugang per E-Mail)') }).click()
    await admin.getByRole('button', { name: saying('Übernahme-Link') }).click()
    const link = await admin.getByRole('textbox', { name: saying('Übernahme-Link') }).inputValue()
    await claim(volunteer, link, 'lena@example.test')
    await expect(volunteer).toHaveURL(/\/freiwillig/)
  })

  await test.step('the client asks for a tandem and is told what happens next', async () => {
    await client.goto('/portal/tandem')
    await client.locator('input[name="shownName"]').fill('Selam')
    for (const [name, value] of TANDEM_CHOICES.client) {
      await client.locator(`input[name="${name}"][value="${value}"]`).check()
    }
    await client.getByRole('button', { name: 'Tandem wünschen' }).click()
    await expect(client.getByText(/Sobald es einen Vorschlag gibt/)).toBeVisible()
  })

  await test.step('a pair is proposed and both say yes', async () => {
    await admin.goto('/tandems')
    await admin.getByRole('button', { name: say('Vorschlagen'), exact: true }).click()
    await expect(admin.getByText(say('Wartet auf Antwort'))).toBeVisible()
    await volunteer.goto('/freiwillig')
    await volunteer.getByRole('button', { name: say('Ja, gerne') }).click()
    await expect(
      volunteer.getByText(
        saying('Sie haben zugesagt. Wir warten auf die Antwort der anderen Person.'),
      ),
    ).toBeVisible()
    await client.goto('/portal')
    await client.getByRole('link', { name: /In Ihrem Tandem wartet etwas/ }).click()
    await client.locator('form:has(input[name="answer"][value="yes"]) button').click()
    await expect(client.getByRole('heading', { name: /Lena/ })).toBeVisible()
  })

  await test.step('they arrange a meeting, and it is agreed', async () => {
    const inTwoDays = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
    await client.locator('input[name="startsAt"]').fill(`${inTwoDays}T17:30`)
    await client.locator('input[name="place"]').fill('Bibliothek')
    await client.getByRole('button', { name: 'Vorschlagen', exact: true }).click()
    await expect(client.getByText(/Sie haben diesen Termin vorgeschlagen/)).toBeVisible()
    await volunteer.goto('/freiwillig')
    await expect(volunteer.getByText(/Bibliothek/).first()).toBeVisible()
    await volunteer.getByRole('button', { name: say('Ja, passt') }).click()
    await expect(volunteer.getByText(say('Abgemacht'))).toBeVisible()
    await client.goto('/portal/tandem')
    await expect(client.getByText('Abgemacht')).toBeVisible()
  })

  await test.step('they write to each other, and nobody has to reload', async () => {
    await client.locator('main a[href^="/portal/tandem/"]').click()
    await volunteer.locator('main a[href^="/freiwillig/tandem/"]').click()
    const write = async (page: typeof client, text: string) => {
      // The page before this one has a box of its own.
      const room = page.locator('.chat-room')
      await room.getByRole('textbox').fill(text)
      await expect(room.getByRole('textbox')).toHaveValue(text)
      await room.getByRole('button', { name: either('Senden') }).click()
      await expect(room.getByText(text, { exact: true })).toHaveCount(1)
    }
    await write(client, 'Ich freue mich auf Donnerstag.')
    await expect(volunteer.getByText('Ich freue mich auf Donnerstag.')).toBeVisible({
      timeout: 20_000,
    })
    await write(volunteer, 'Ich mich auch!')
    await expect(client.getByText('Ich mich auch!')).toBeVisible({ timeout: 20_000 })
    await volunteer.goto('/freiwillig')
    await client.goto('/portal/tandem')
  })

  await test.step('they set a goal both see, and note a meeting', async () => {
    await volunteer.locator('input[name="focus"]').fill('Die Prüfung B1 bestehen')
    await volunteer
      .getByRole('button', { name: say('Speichern') })
      .first()
      .click()
    await expect(async () => {
      await client.reload()
      await expect(client.locator('input[name="focus"]')).toHaveValue('Die Prüfung B1 bestehen', {
        timeout: 5_000,
      })
    }).toPass()
    await client.locator('summary', { hasText: 'Treffen notieren' }).click()
    await client.locator('input[name="metOn"]').fill(new Date().toISOString().slice(0, 10))
    await client.locator('textarea[name="note"]').fill('Kaffee getrunken')
    await client
      .locator('form:has(input[name="metOn"])')
      .getByRole('button', { name: 'Speichern' })
      .click()
    await expect(client.locator('li', { hasText: 'Kaffee getrunken' })).toBeVisible()
  })

  await test.step('one of them wants to talk, and the coordination sees it on the home', async () => {
    await client.getByRole('button', { name: 'Mit der Koordination sprechen' }).click()
    await expect(client.getByText(/Die Koordination meldet sich/)).toBeVisible()
    await admin.goto('/')
    await expectOnStartPage(admin.getByText(say('Möchte mit Ihnen sprechen')).first())
  })

  await test.step('the client ends it, and the volunteer reads that it is over', async () => {
    await client.locator('summary', { hasText: 'Tandem beenden' }).click()
    await client.getByRole('button', { name: 'Tandem beenden' }).click()
    await expect(client.getByText(/Ihr Tandem ist zu Ende/)).toBeVisible()
    await volunteer.goto('/freiwillig')
    await expect(volunteer.getByText(say('Ihr Tandem ist zu Ende'))).toBeVisible()
    await volunteer.getByRole('link', { name: say('Mein Einsatz zum Ausdrucken') }).click()
    await expect(volunteer.getByText(say('1 Treffen'))).toBeVisible()
  })

  // Only our own installation sells the product; a customer's has no such page.
  if (!SECOND_ORGANISATION) {
    await test.step('whoever sells the product finds the letter ready and notes it as sent', async () => {
      await admin.goto('/manage/growth')
      const letter = admin.getByRole('form', { name: /^Nachricht an/ })
      await expect(letter.getByLabel('Text', { exact: true })).toHaveValue(/ohne Konto/)
      await admin.getByRole('button', { name: 'Habe ich selbst verschickt' }).click()
      await expect(admin.getByText(/Angeschrieben · Nächste Nachricht am/)).toBeVisible()
      await admin.getByRole('button', { name: 'Persönliche Präsentation erstellen' }).click()
      await expect(admin.getByRole('heading', { name: /^Bereit für/ })).toBeVisible()
    })

    await test.step('somebody they know is invited, talks with them, and is taken out again', async () => {
      await admin.goto('/manage/growth')
      await admin.getByText('Person hinzufügen, die Sie kennen').click()
      await admin.getByLabel('Name, wie Sie die Person ansprechen').fill('Erika')
      await admin.getByLabel('Woran arbeitet sie?').selectOption('sozialarbeit')
      await admin.getByRole('button', { name: 'Hinzufügen', exact: true }).first().click()
      await expect(admin.getByText('Hinzugefügt. Die Einladung liegt bereit.')).toBeVisible()

      const erika = admin.locator('li[id^="p-"]', { hasText: 'Erika' })
      await expect(erika.getByLabel('Text', { exact: true })).toHaveValue(/^Hallo Erika\n\n/)
      await erika.getByRole('button', { name: 'Habe ich selbst verschickt' }).click()
      await erika.getByLabel('Termin').fill('2030-01-15T10:00')
      await erika.getByRole('button', { name: 'Termin festhalten' }).click()
      await expect(erika.locator('summary').first()).toContainText('15. Januar')

      await erika.getByText('Gespräch führen').click()
      await erika.locator('[name="note.day"]').fill('Drei Listen und ein Zettel.')
      await erika.getByRole('button', { name: 'Wer noch' }).click()
      await erika.getByRole('button', { name: 'Festhalten', exact: true }).click()
      await expect(admin.getByText('Festgehalten. Der Dank liegt bereit.')).toBeVisible()
      await expect(admin.locator('[data-adk="what-they-said"]')).toContainText('Drei Listen')
      await expect(erika.getByLabel('Text', { exact: true })).toHaveValue(/Danke, dass du dir Zeit/)

      await erika.getByRole('button', { name: 'Entfernen' }).click()
      await admin.getByRole('dialog').getByRole('button', { name: 'Entfernen' }).click()
      await expect(erika).toHaveCount(0)
      await expect(admin.locator('[data-adk="what-they-said"]')).toHaveCount(0)
    })
  }

  await test.step('a complaint is answered, and the client is told', async () => {
    await client.goto('/portal/complaints')
    await client.locator('#complaint-body').fill('Auf meine Fragen hat niemand geantwortet.')
    await client.locator('form button[type="submit"]').click()
    await expect(client.locator('.alert-success')).toBeVisible()
    await admin.goto('/complaints')
    await admin.locator('textarea[name="response"]').fill('Das tut uns leid. Wir rufen Sie an.')
    await admin.locator('form:has(textarea[name="response"]) button[type="submit"]').click()
    await expect(admin.locator('textarea[name="response"]')).toHaveCount(0)
    await expect(async () => {
      await client.goto('/portal')
      await expect(client.getByText(/Meldung oder Beschwerde wurde beantwortet/)).toBeVisible({
        timeout: 5_000,
      })
    }).toPass()
    await client.getByRole('button', { name: /Meldung oder Beschwerde/ }).click()
    await expect(client.getByText('Das tut uns leid. Wir rufen Sie an.')).toBeVisible()
  })
})
