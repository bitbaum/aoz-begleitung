/**
 * B10 — a client's own insurance and permit dates, reminded to the CLIENT, in
 * their language, on the same milestone days the staff reminder uses
 * (`isMilestoneDay`: 60, 30, 14, 7, 1, 0). Opt-out per person
 * (`NOTIFICATION_LISTS.expiry`); a fact staff rejected is not reminded.
 *
 * The subject never names the document; the body names only its kind and
 * date. Simulated clients and anyone without a confirmed address get nothing
 * (`deliverPersonal`). The shared staff reminder (`notifyStaff`) is unchanged.
 */
import { inArray } from 'drizzle-orm'
import { getAppUrl } from '@/lib/config/app-url'
import { db, resident } from '@/lib/db'
import { expiringFacts, isMilestoneDay, type ExpiringFact } from '@/lib/client-facts/renewals'
import { createTranslator, LOCALES, type LocaleId } from '@/lib/i18n'
import { deliverPersonal, type DeliveryOutcome } from './deliver'
import { NOTIFICATION_LISTS } from './lists'

/** The languages this mail is written in (the S5 dictionary block). */
export const REMINDER_LOCALES: readonly LocaleId[] = ['de', 'en', 'fr', 'uk', 'ru', 'ar', 'tr']

const LANGUAGE_NAMES: Record<string, LocaleId> = {
  deutsch: 'de',
  german: 'de',
  englisch: 'en',
  english: 'en',
  französisch: 'fr',
  french: 'fr',
  ukrainisch: 'uk',
  ukrainian: 'uk',
  russisch: 'ru',
  russian: 'ru',
  arabisch: 'ar',
  arabic: 'ar',
  türkisch: 'tr',
  turkish: 'tr',
}

/** Pure: the first language on the profile the mail can be written in, else German. */
export function reminderLocale(languages: readonly string[] | null | undefined): LocaleId {
  for (const raw of languages ?? []) {
    const value = raw.trim().toLowerCase()
    const id = (REMINDER_LOCALES as readonly string[]).includes(value)
      ? (value as LocaleId)
      : LANGUAGE_NAMES[value]
    if (id) return id
  }
  return 'de'
}

/** Pure: which facts deserve a reminder today. */
export function dueReminders(facts: readonly ExpiringFact[]): ExpiringFact[] {
  return facts.filter((fact) => fact.status !== 'REJECTED' && isMilestoneDay(fact.daysLeft))
}

/** Pure: the words of one reminder, in one language. */
export function reminderContent(fact: Pick<ExpiringFact, 'kind' | 'validUntil'>, locale: LocaleId) {
  const t = createTranslator(locale)
  const date = fact.validUntil.toLocaleDateString(LOCALES[locale].intlTag, { timeZone: 'UTC' })
  const line = t(fact.kind === 'PERMIT' ? 'notify.expiry.permit' : 'notify.expiry.insurance')
  return {
    subject: t('notify.expiry.subject'),
    lang: LOCALES[locale].intlTag,
    dir: LOCALES[locale].dir,
    preheader: t('notify.expiry.preheader'),
    heading: t('notify.expiry.heading'),
    body: line.replace('«0»', date),
    action: t('notify.expiry.action'),
    reason: t('notify.expiry.reason'),
    unsubscribe: t('notify.unsubscribe'),
  }
}

export async function sendExpiryReminders(
  now: Date,
): Promise<Partial<Record<DeliveryOutcome, number>>> {
  const outcomes: Partial<Record<DeliveryOutcome, number>> = {}
  const due = dueReminders(await expiringFacts(now))
  if (due.length === 0) return outcomes
  const profiles = await db.query.resident.findMany({
    where: inArray(resident.id, [...new Set(due.map((fact) => fact.resident.id))]),
    columns: { id: true, languages: true, isSimulated: true, isPlaceholder: true },
  })
  const byId = new Map(profiles.map((row) => [row.id, row]))
  const portal = `${getAppUrl()}/portal`
  for (const fact of due) {
    const profile = byId.get(fact.resident.id)
    // Nobody behind a simulated or placeholder profile reads mail.
    if (!profile || profile.isSimulated || profile.isPlaceholder) continue
    const words = reminderContent(fact, reminderLocale(profile.languages))
    const outcome = await deliverPersonal({
      subscriber: { kind: 'resident', id: profile.id },
      list: NOTIFICATION_LISTS.expiry,
      periodKey: `${fact.kind.toLowerCase()}:${fact.id}:${fact.daysLeft}`,
      subject: words.subject,
      content: {
        lang: words.lang,
        dir: words.dir,
        preheader: words.preheader,
        heading: words.heading,
        blocks: [
          { type: 'paragraph', text: words.body },
          { type: 'button', label: words.action, url: portal },
        ],
        footer: { reason: words.reason },
      },
      unsubscribeLabel: words.unsubscribe,
    })
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
  }
  return outcomes
}
