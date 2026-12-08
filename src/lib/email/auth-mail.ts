/**
 * The account mails AccountKit sends (sign-in link, address confirmation,
 * password reset), in German.
 *
 * Why this exists: `createAuthMailer` from @bitbaum/accountkit 0.32 only lets
 * a product override the SUBJECT per kind; its fallback body is hard-coded
 * English ("On another device? Type this code…", "If you did not request
 * this…"). With German subjects that produced a mail whose heading was
 * "Bei AOZ anmelden" and whose body was English. Its `render` hook takes over
 * the whole mail, so AOZ renders every kind here and keeps the transport,
 * origin check and undeliverable-address rule in AccountKit.
 *
 * The claim mails (staff invite, tandem volunteer welcome) are sent by AOZ
 * itself from `templates.ts` and were already German.
 */

import type { AuthMailExtra, AuthMailKind } from '@bitbaum/accountkit/auth/server'
import { BRAND } from '@/lib/config/brand'
import { EMAIL_COLORS } from './tokens'

export interface RenderedAuthMail {
  subject: string
  text: string
  html: string
}

/** "123456" → "123 456": easier to read off one screen and type into another. */
export function spacedCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const FONT = 'font-family: Arial, sans-serif;'
const HEADER = `${FONT} color: ${EMAIL_COLORS.text}; margin-bottom: 16px;`
const PARAGRAPH = `${FONT} color: ${EMAIL_COLORS.textBody}; font-size: 14px; line-height: 1.5;`
const BUTTON = `display: inline-block; background-color: ${EMAIL_COLORS.info}; color: ${EMAIL_COLORS.onAccent}; text-decoration: none; padding: 12px 28px; border-radius: 6px; ${FONT} font-size: 14px; font-weight: 600;`
const CODE_PANEL = `background-color: ${EMAIL_COLORS.infoBg}; border: 1px solid ${EMAIL_COLORS.infoBorder}; border-radius: 6px; padding: 20px; margin: 20px 0; text-align: center;`
const CODE = `font-family: monospace; font-size: 28px; font-weight: 700; color: ${EMAIL_COLORS.infoStrong}; letter-spacing: 3px; margin: 0;`
const FOOTER = `${FONT} color: ${EMAIL_COLORS.textMuted}; font-size: 12px; margin-top: 24px; border-top: 1px solid ${EMAIL_COLORS.border}; padding-top: 12px;`

const IGNORE = 'Falls Sie das nicht angefordert haben, können Sie diese E-Mail ignorieren.'
const FOOTER_TEXT = `Diese E-Mail wurde automatisch von ${BRAND.productName} verschickt.`

interface Copy {
  subject: string
  heading: string
  intro: string
  button: string
  /** Extra lines after the link (plain text; also rendered as paragraphs). */
  after: string[]
}

function copyFor(kind: AuthMailKind, code: string | undefined): Copy {
  const name = BRAND.productName
  switch (kind) {
    case 'magicLink':
      return {
        subject: `Bei ${name} anmelden`,
        heading: `Bei ${name} anmelden`,
        intro: `Mit dem Knopf unten melden Sie sich bei ${name} an.`,
        button: 'Jetzt anmelden',
        after: [
          ...(code
            ? [
                'Auf einem anderen Gerät? Geben Sie diesen Code auf der Seite ein, auf der Sie den Link angefordert haben:',
              ]
            : []),
          code ? 'Link und Code gelten je 10 Minuten.' : 'Der Link gilt 10 Minuten.',
          IGNORE,
        ],
      }
    case 'verify':
      return {
        subject: `E-Mail-Adresse für ${name} bestätigen`,
        heading: 'E-Mail-Adresse bestätigen',
        intro: `Bestätigen Sie diese E-Mail-Adresse für Ihr Konto bei ${name}. Danach können Sie sich anmelden und Ihr Passwort selbst zurücksetzen.`,
        button: 'E-Mail-Adresse bestätigen',
        after: [IGNORE],
      }
    case 'reset':
      return {
        subject: `Passwort für ${name} zurücksetzen`,
        heading: 'Passwort zurücksetzen',
        intro: `Sie haben ein neues Passwort für ${name} angefordert. Mit dem Knopf unten legen Sie es fest.`,
        button: 'Neues Passwort festlegen',
        after: [`${IGNORE} Ihr Passwort bleibt dann unverändert.`],
      }
  }
}

/**
 * AccountKit's `render` hook. `extra.code` is printed for a sign-in link, so
 * the mailer must be created with `codes: true`.
 */
export function renderAuthMail(
  kind: AuthMailKind,
  url: string,
  extra: AuthMailExtra = {},
): RenderedAuthMail {
  const code = kind === 'magicLink' && extra.code ? spacedCode(extra.code) : undefined
  const copy = copyFor(kind, code)

  // The code sits right after the sentence that introduces it.
  const textAfter = copy.after.flatMap((line, i) => (code && i === 0 ? [line, code] : [line]))
  const text = [copy.heading, copy.intro, url, ...textAfter, FOOTER_TEXT].join('\n\n')

  const afterHtml = copy.after
    .map((line, i) =>
      code && i === 0
        ? `<p style="${PARAGRAPH}">${escapeHtml(line)}</p>
    <div style="${CODE_PANEL}"><p style="${CODE}">${escapeHtml(code)}</p></div>`
        : `<p style="${PARAGRAPH}">${escapeHtml(line)}</p>`,
    )
    .join('\n    ')

  const html = `
    <h2 style="${HEADER}">${escapeHtml(copy.heading)}</h2>
    <p style="${PARAGRAPH}">${escapeHtml(copy.intro)}</p>
    <p style="${PARAGRAPH}">
      <a href="${escapeHtml(url)}" style="${BUTTON}">${escapeHtml(copy.button)}</a>
    </p>
    ${afterHtml}
    <p style="${FOOTER}">${escapeHtml(FOOTER_TEXT)}</p>
  `

  return { subject: copy.subject, text, html }
}
