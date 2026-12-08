/**
 * F4 — the weekly «Freizeit» mail to a client: up to five offers the rules
 * found for them this week, each with its reasons («weil …»), in their
 * language (`reminderLocale`), on the digest day.
 *
 * Rules, not AI: the same pure engine as the agenda (`lib/match`). Never an
 * empty mail — a week with nothing that fits sends nothing. Never to a
 * simulated or placeholder person, never without a confirmed address, and
 * one per person and week (`deliverPersonal`, list `freizeit`, opt-out).
 */
import { and, eq, gte, inArray, lt, ne } from 'drizzle-orm'
import type { MailBlock } from '@bitbaum/mail-kit'
import { getAppUrl } from '@/lib/config/app-url'
import { activityRecommendation, db, houseEvent, placement, resident } from '@/lib/db'
import { listActivities } from '@/lib/data/activities'
import { createTranslator, LOCALES, type LocaleId, type MessageKey } from '@/lib/i18n'
import { suggestForClient, type Suggestion } from '@/lib/agenda/suggest'
import { deliverPersonal, type DeliveryOutcome } from './deliver'
import { reminderLocale } from './expiry-reminders'
import { isoWeekKey, NOTIFICATION_LISTS } from './lists'

/** At most this many offers in one mail. */
export const FREIZEIT_MAIL_LIMIT = 5
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** Pure: the words of one week's mail, or null when there is nothing to send. */
export function composeFreizeitMail(
  suggestions: readonly Suggestion[],
  locale: LocaleId,
  appUrl: string,
) {
  if (suggestions.length === 0) return null
  const t = createTranslator(locale)
  const agenda = `${appUrl}/portal/agenda`
  const date = (value: Date) =>
    value.toLocaleDateString(LOCALES[locale].intlTag, {
      timeZone: 'Europe/Zurich',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
  const blocks: MailBlock[] = [
    { type: 'paragraph', text: t('freizeit.mail.intro') },
    ...suggestions.slice(0, FREIZEIT_MAIL_LIMIT).map((suggestion): MailBlock => ({
      type: 'paragraph',
      text: [
        suggestion.startsAt
          ? `${suggestion.title} (${date(suggestion.startsAt)})`
          : suggestion.title,
        `${t('match.because')} ${suggestion.reasons.map((key) => t(key as MessageKey)).join(', ')}`,
      ].join(' — '),
    })),
    { type: 'button', label: t('freizeit.mail.action'), url: agenda },
  ]
  return {
    subject: t('freizeit.mail.subject'),
    lang: LOCALES[locale].intlTag,
    dir: LOCALES[locale].dir,
    preheader: t('freizeit.mail.preheader'),
    heading: t('freizeit.mail.heading'),
    blocks,
    reason: t('freizeit.mail.reason'),
    unsubscribe: t('freizeit.mail.unsubscribe'),
  }
}

export async function sendFreizeitDigests(
  now: Date,
): Promise<Partial<Record<DeliveryOutcome, number>>> {
  const outcomes: Partial<Record<DeliveryOutcome, number>> = {}
  // Real, placed clients only: the simulated world never reaches an inbox.
  const clients = await db
    .select({
      id: resident.id,
      interests: resident.interests,
      languages: resident.languages,
      unitId: placement.housingUnitId,
    })
    .from(resident)
    .innerJoin(placement, eq(placement.residentId, resident.id))
    .where(
      and(
        eq(resident.isSimulated, false),
        eq(resident.isPlaceholder, false),
        eq(placement.status, 'ACTIVE'),
      ),
    )
  if (clients.length === 0) return outcomes

  const activities = await listActivities({ publishedOnly: true, activeOn: now })
  const events = await db
    .select({
      id: houseEvent.id,
      title: houseEvent.title,
      startsAt: houseEvent.startsAt,
      status: houseEvent.status,
      unitId: houseEvent.housingUnitId,
    })
    .from(houseEvent)
    .where(
      and(
        inArray(houseEvent.housingUnitId, [...new Set(clients.map((c) => c.unitId))]),
        gte(houseEvent.startsAt, now),
        lt(houseEvent.startsAt, new Date(now.getTime() + WEEK_MS)),
        ne(houseEvent.status, 'CANCELLED'),
      ),
    )

  const recommended = await db
    .select({
      residentId: activityRecommendation.residentId,
      activityId: activityRecommendation.activityId,
    })
    .from(activityRecommendation)
    .where(
      inArray(
        activityRecommendation.residentId,
        clients.map((c) => c.id),
      ),
    )

  const appUrl = getAppUrl()
  const week = isoWeekKey(now)
  for (const client of clients) {
    const suggestions = suggestForClient(
      { interests: client.interests, languages: client.languages ?? [] },
      activities.map((activity) => ({
        ...activity,
        recommended: recommended.some(
          (row) => row.residentId === client.id && row.activityId === activity.id,
        ),
      })),
      events.filter((event) => event.unitId === client.unitId),
      now,
      FREIZEIT_MAIL_LIMIT,
    )
    const mail = composeFreizeitMail(suggestions, reminderLocale(client.languages), appUrl)
    if (!mail) continue
    const outcome = await deliverPersonal({
      subscriber: { kind: 'resident', id: client.id },
      list: NOTIFICATION_LISTS.freizeit,
      periodKey: week,
      subject: mail.subject,
      content: {
        lang: mail.lang,
        dir: mail.dir,
        preheader: mail.preheader,
        heading: mail.heading,
        blocks: mail.blocks,
        footer: { reason: mail.reason },
      },
      unsubscribeLabel: mail.unsubscribe,
    })
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
  }
  return outcomes
}
