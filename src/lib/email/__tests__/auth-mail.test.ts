/**
 * Every account mail is German from subject to last line. AccountKit's own
 * body is English, so a German subject over it produced a mixed-language
 * sign-in mail (dogfooding, 2026-12-08). The second block drives the real
 * mailer the runtime exports, so dropping `render` fails here too.
 */
import type { AuthMailKind } from '@bitbaum/accountkit/auth/server'
import { renderAuthMail } from '../auth-mail'
import { BRAND } from '@/lib/config/brand'
import { getAppUrl } from '@/lib/config/app-url'

/**
 * What reached the transport. AccountKit calls mail-kit from node_modules,
 * which `vi.mock` does not reach, so the wire is stubbed instead: the Resend
 * request body is the mail as sent, and nothing leaves the machine.
 */
const sent: { subject: string; text: string; html?: string }[] = []

/** Words of AccountKit's English template and English mail in general. */
const ENGLISH =
  /\b(the|you|your|this|that|and|on|another|device|type|minutes?|if|did|not|request(ed)?|ignore|email|sign|reset|confirm|password|link and|each|works?)\b/i

const URL_ = 'https://aoz.example/api/auth/magic-link/verify?token=abc'

/** The prose of a mail: the link itself is not language. */
const prose = (s: string) => s.replaceAll(URL_, '').replace(/<[^>]+>/g, ' ')

const EXPECTED_SUBJECT: Record<AuthMailKind, string> = {
  magicLink: `Bei ${BRAND.productName} anmelden`,
  verify: `E-Mail-Adresse für ${BRAND.productName} bestätigen`,
  reset: `Passwort für ${BRAND.productName} zurücksetzen`,
}

describe('renderAuthMail', () => {
  for (const kind of ['magicLink', 'verify', 'reset'] as const) {
    it(`${kind}: German subject, text and HTML, no English`, () => {
      const mail = renderAuthMail(kind, URL_, { code: '123456' })
      expect(mail.subject).toBe(EXPECTED_SUBJECT[kind])
      for (const part of [mail.subject, mail.text, mail.html]) {
        expect(prose(part)).not.toMatch(ENGLISH)
      }
      expect(mail.text).toContain(URL_)
      expect(mail.html).toContain(URL_)
      expect(mail.text).toContain('ignorieren')
    })
  }

  it('prints the sign-in code, spaced, in text and HTML', () => {
    const mail = renderAuthMail('magicLink', URL_, { code: '123456' })
    expect(mail.text).toContain('123 456')
    expect(mail.html).toContain('123 456')
    expect(mail.text).toContain('Link und Code gelten je 10 Minuten.')
  })

  it('a sign-in link without a code does not mention one', () => {
    const mail = renderAuthMail('magicLink', URL_)
    expect(mail.text).not.toMatch(/Code/)
    expect(mail.text).toContain('Der Link gilt 10 Minuten.')
  })

  it('the code is only printed in a sign-in mail', () => {
    expect(renderAuthMail('reset', URL_, { code: '123456' }).text).not.toContain('123 456')
  })

  it('escapes the link in HTML', () => {
    const mail = renderAuthMail('verify', 'https://aoz.example/?a=1&b="2"')
    expect(mail.html).toContain('a=1&amp;b=&quot;2&quot;')
  })
})

describe('the runtime mailer', () => {
  beforeEach(() => {
    sent.length = 0
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: unknown, init?: { body?: string }) => {
        sent.push(JSON.parse(String(init?.body)))
        return new Response(JSON.stringify({ id: 'test' }), { status: 200 })
      }),
    )
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('sends the German mail for every kind, with the code on a sign-in link', async () => {
    const { sharedAuthMailer } = await import('@/lib/auth/shared/runtime')
    expect(sharedAuthMailer.codes).toBe(true)
    const link = `${new URL(getAppUrl()).origin}/api/auth/x?token=t`
    await sharedAuthMailer.send('magicLink', 'person@example.ch', link, { code: '654321' })
    await sharedAuthMailer.send('verify', 'person@example.ch', link)
    await sharedAuthMailer.send('reset', 'person@example.ch', link)

    expect(sent.map((m) => m.subject)).toEqual([
      EXPECTED_SUBJECT.magicLink,
      EXPECTED_SUBJECT.verify,
      EXPECTED_SUBJECT.reset,
    ])
    expect(sent[0]!.text).toContain('654 321')
    for (const mail of sent) {
      expect(mail.text.replaceAll(link, '')).not.toMatch(ENGLISH)
    }
  })
})
