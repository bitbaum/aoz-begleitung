/**
 * Finding customers: who we write to and what we say. The rules (four mails at
 * most, any answer stops them, one person at a time) are
 * `@bitbaum/adminkit/growth`; the words are here.
 *
 * Every sentence is true of the product today. No customers, no results and no
 * savings are claimed: there are none yet. A mail says what the reader can try
 * right now and asks one question.
 */
import { fill, type MailDraft, type Prospect } from '@bitbaum/adminkit/growth'
import { BRAND } from './brand'

/** The organisation this installation was made for: the first one to write to. */
export const FIRST_PROSPECT: Prospect = {
  id: 'operator',
  organisation: BRAND.orgName,
  segment: 'housing',
  region: '',
  language: 'de',
  contact: { role: 'Leitung Wohnen und Begleitung' },
  signals: [],
  why: 'Diese Installation ist für sie gebaut: ihre Rollen, ihre Wörter, ihre Abläufe.',
  hook: '',
  ask: '',
  order: 0,
}

export interface DraftValues {
  /** «Guten Tag» or «Guten Tag Frau Muster», as the seller knows it. */
  name: string
  sender: string
  /** The address of the demo. */
  site: string
  /** Null when no demo password is set. */
  password: string | null
  /** The personal presentation link of this organisation, once there is one. */
  presentation: string | null
}

const DOOR = `{site}
Passwort: {password}`

const LETTERS: readonly MailDraft[] = [
  {
    subject: 'Wohnen und Begleitung: zum Ausprobieren',
    body: `Guten Tag{name}

Ich habe ein Programm für Organisationen gebaut, die Menschen unterbringen und begleiten. Fachpersonen sehen am Morgen, was auf sie wartet. ${BRAND.clientTermPlural} melden, fragen und planen in ihrer Sprache.

Sie können es sofort ansehen, ohne Konto. Alle Personen darin sind erfunden:

${DOOR}

Wählen Sie Ihre Rolle, zum Beispiel Jobcoach. Oben wechseln Sie jederzeit zur Sicht der ${BRAND.clientTermPlural}. Adresse und Passwort dürfen Sie im Team weitergeben.

Was fehlt, oder was stimmt nicht mit Ihrem Alltag überein? Eine Zeile genügt.

Freundliche Grüsse
{sender}`,
  },
  {
    subject: 'Zwei Minuten als Jobcoach',
    body: `Guten Tag{name}

Falls Sie noch nicht dazu gekommen sind, hier der kürzeste Weg: Öffnen Sie die Demo, wählen Sie «Jobcoach» und erfassen Sie einen Einsatzplatz. Wechseln Sie dann oben die Seite: Der Platz ist im Portal zu sehen, und man kann sich melden.

${DOOR}

Wer bei Ihnen sollte das noch sehen?

Freundliche Grüsse
{sender}`,
  },
  {
    subject: 'Wie ein Pilot aussehen könnte',
    body: `Guten Tag{name}

Ein Vorschlag, wie Sie es ohne grosses Risiko prüfen könnten: ein Standort, ein Team, ein festes Enddatum. Vorher halten wir fest, woran wir den Nutzen messen. Datenschutz und Hosting klären wir, bevor echte Angaben hineinkommen.

{more}

Hätten Sie in den nächsten zwei Wochen zwanzig Minuten dafür?

Freundliche Grüsse
{sender}`,
  },
  {
    subject: 'Soll ich es ruhen lassen?',
    body: `Guten Tag{name}

Ich habe nichts gehört und möchte Sie nicht weiter stören. Das ist deshalb meine letzte Nachricht dazu.

Die Demo bleibt offen, falls Sie später darauf zurückkommen möchten:

${DOOR}

Freundliche Grüsse
{sender}`,
  },
]

/** The letter for one step. A value that is missing stays visible as a slot, so it cannot be sent unnoticed. */
export function letter(step: number, values: DraftValues): MailDraft {
  const template = LETTERS[step] ?? LETTERS[LETTERS.length - 1]
  const slots: Record<string, string> = {
    name: values.name ? ` ${values.name}` : '',
    sender: values.sender,
    site: values.site,
    ...(values.password ? { password: values.password } : {}),
  }
  const more = values.presentation
    ? `Auf dieser Seite steht das Wichtigste, für Sie zusammengestellt:\n${values.presentation}`
    : `Zum Ansehen:\n${DOOR}`
  return {
    subject: template.subject,
    body: fill(template.body.replace('{more}', more), slots),
  }
}

export const LETTER_PROBLEMS: Record<string, string> = {
  'subject-length': 'Der Betreff braucht zwei bis sechs Wörter.',
  'unfilled-slot': 'Eine Lücke in geschweiften Klammern ist noch offen.',
  'no-link': 'Es fehlt ein Link.',
  'too-many-links': 'Ein Link genügt.',
  'too-long': 'Der Text ist zu lang für ein Telefon.',
  markup: 'Bitte nur einfachen Text.',
  empty: 'Betreff oder Text fehlt.',
}
