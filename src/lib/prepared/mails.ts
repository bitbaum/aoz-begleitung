import { STAFF_INTL, STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { BRAND } from '@/lib/config/brand'
import type { CareerProfile } from '@/lib/config/career'
import { CV_TEXT, languageName } from '@/lib/career/cv-model'

/**
 * Letters to people outside: an employer, a repair company. Written from what
 * is on file and nothing else; a missing fact is a missing sentence. They go
 * out through the colleague's own mail program, so nothing is sent from here.
 */
export interface Mail {
  subject: string
  text: string
}

const paragraphs = (...parts: (string | null | false | undefined)[]) =>
  parts.filter(Boolean).join('\n\n')

const signed = (sender: string) => `Freundliche Grüsse\n${sender}\n${BRAND.orgName}`

const dear = (contact: string | null) => (contact ? `Guten Tag ${contact}` : 'Guten Tag')

const dayMonth = (date: Date) =>
  date.toLocaleDateString(STAFF_INTL, { day: 'numeric', month: 'long', timeZone: 'Europe/Zurich' })

export function applicationMail(input: {
  name: string
  sender: string
  listing: { title: string; contactName: string | null }
  /** Paid work and training; otherwise somebody wants to volunteer. */
  isWork: boolean
  /** Null when there is none, or the client does not share it. */
  profile: CareerProfile | null
  withCv: boolean
}): Mail {
  const { name, sender, listing, isWork, profile, withCv } = input
  const job = profile?.experience[0]
  const facts = profile
    ? [
        profile.headline && `Kurz gesagt: ${profile.headline}.`,
        job && `Erfahrung: ${[job.role, job.organisation].filter(Boolean).join(', ')}.`,
        profile.skills.length > 0 && `Kenntnisse: ${profile.skills.slice(0, 5).join(', ')}.`,
        profile.languages.length > 0 &&
          `Sprachen: ${profile.languages
            .map(
              ({ code, level }) =>
                `${languageName(code, STAFF_LANGUAGE)} (${level === 'NATIVE' ? CV_TEXT[STAFF_LANGUAGE].native : level})`,
            )
            .join(', ')}.`,
        profile.hoursPerWeek && `Möglich sind ${profile.hoursPerWeek} Stunden pro Woche.`,
      ].filter(Boolean)
    : []
  return {
    subject: `${isWork ? 'Bewerbung' : 'Anfrage'}: ${listing.title}`,
    text: paragraphs(
      dear(listing.contactName),
      isWork
        ? `Ich begleite ${name} bei der Suche nach Arbeit. ${name} interessiert sich für «${listing.title}», und wir möchten uns gerne bei Ihnen bewerben.`
        : `Ich begleite ${name}. ${name} möchte sich engagieren und interessiert sich für «${listing.title}».`,
      facts.join('\n'),
      withCv && 'Den Lebenslauf finden Sie im Anhang.',
      `Darf sich ${name} bei Ihnen vorstellen?${isWork ? ' Auch ein halber Tag zum Schnuppern ist möglich.' : ''}`,
      signed(sender),
    ),
  }
}

export function followUpMail(input: {
  name: string
  sender: string
  since: Date
  listing: { title: string; contactName: string | null }
}): Mail {
  const { name, sender, since, listing } = input
  return {
    subject: `Nachfrage: ${listing.title}`,
    text: paragraphs(
      dear(listing.contactName),
      `Am ${dayMonth(since)} haben wir Ihnen wegen ${name} und «${listing.title}» geschrieben. Haben Sie schon entscheiden können?`,
      `${name} hat weiterhin Interesse und kommt gerne für ein Gespräch vorbei. Fehlt Ihnen noch etwas, schicke ich es Ihnen sofort.`,
      signed(sender),
    ),
  }
}

/** To a repair company. Without the name of whoever reported it. */
export function repairMail(input: {
  sender: string
  title: string
  description: string
  address: string
  location: string | null
  since: Date
}): Mail {
  const { sender, title, description, address, location, since } = input
  return {
    subject: `Reparatur: ${title}, ${address}`,
    text: paragraphs(
      'Guten Tag',
      `Bitte übernehmen Sie diese Reparatur, gemeldet am ${dayMonth(since)}:`,
      [`Was: ${title}`, `Wo: ${[address, location].filter(Boolean).join(', ')}`].join('\n'),
      description.trim() !== title.trim() && description.trim(),
      'Wann können Sie kommen? Wir sagen den Leuten in der Wohnung Bescheid.',
      signed(sender),
    ),
  }
}

/** Opens the colleague's own mail program with everything filled in. */
export function mailtoHref(to: string | null, mail: Mail): string {
  const query = `subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.text.replace(/\n/g, '\r\n'))}`
  return `mailto:${to ? encodeURIComponent(to).replace('%40', '@') : ''}?${query}`
}
