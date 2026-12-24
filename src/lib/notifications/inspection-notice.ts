/**
 * S3 — an announced inspection, mailed to each resident of the unit, in their
 * language: who comes (the inspector's name, as the portal card shows it),
 * when (the window, Europe/Zurich time) and why (the kind of visit). Nothing
 * more: no address, no room, no other resident — the subject is read on lock
 * screens and the body says only what the portal card already says.
 *
 * Opt-out per person (`NOTIFICATION_LISTS.inspection`). Once per booking
 * window (`inspectionNoticePeriodKey`): a rescheduled visit is a new notice,
 * a double submit of the same window is not. Simulated and placeholder
 * residents get nothing, and a /demo persona's booking mails nobody.
 */
import { and, eq } from 'drizzle-orm'
import { getAppUrl } from '@/lib/config/app-url'
import type { InspectionKindId } from '@/lib/config/inspections'
import { db, placement, resident } from '@/lib/db'
import { formatWindow } from '@/lib/housing-ops/format'
import { logger } from '@/lib/logger'
import { createTranslator, LOCALES, type LocaleId } from '@/lib/i18n'
import { viewerWorld, type WorldViewer } from '@/lib/simulation/world'
import { deliverPersonal, type DeliveryOutcome } from './deliver'
import { reminderLocale } from './expiry-reminders'
import { NOTIFICATION_LISTS } from './lists'

export interface InspectionVisit {
  id: string
  kind: InspectionKindId
  from: Date
  until: Date
  /** The inspector's name as the portal card shows it; null = "a professional". */
  inspectorName: string | null
}

/** Pure: once per booking window — a new window is a new notice. */
export function inspectionNoticePeriodKey(visit: Pick<InspectionVisit, 'id' | 'from' | 'until'>) {
  return `inspection:${visit.id}:${visit.from.toISOString()}:${visit.until.toISOString()}`
}

/** Once per window that was called off. */
export function inspectionCancelledPeriodKey(
  visit: Pick<InspectionVisit, 'id' | 'from' | 'until'>,
) {
  return `${inspectionNoticePeriodKey(visit)}:cancelled`
}

/** Pure: the words of one notice, in one language. */
export function inspectionNoticeContent(
  visit: Pick<InspectionVisit, 'kind' | 'from' | 'until' | 'inspectorName'>,
  locale: LocaleId,
  cancelled = false,
) {
  const t = createTranslator(locale)
  const facts = [
    {
      label: t('housing.inspection.when'),
      value: formatWindow(visit.from, visit.until, LOCALES[locale].intlTag),
    },
    {
      label: t('housing.inspection.who'),
      value: visit.inspectorName ?? t('housing.inspection.whoUnknown'),
    },
    { label: t('housing.inspection.why'), value: t(`housing.inspection.kind.${visit.kind}`) },
  ]
  return {
    subject: t(cancelled ? 'notify.inspection.cancelled.subject' : 'notify.inspection.subject'),
    lang: LOCALES[locale].intlTag,
    dir: LOCALES[locale].dir,
    preheader: t(
      cancelled ? 'notify.inspection.cancelled.preheader' : 'notify.inspection.preheader',
    ),
    heading: t(cancelled ? 'notify.inspection.cancelled.heading' : 'housing.inspection.title'),
    intro: t(cancelled ? 'notify.inspection.cancelled.body' : 'housing.inspection.intro'),
    facts,
    access: cancelled ? null : t('housing.inspection.access'),
    action: t('notify.inspection.action'),
    reason: t('notify.inspection.reason'),
    unsubscribe: t('notify.inspection.unsubscribe'),
  }
}

export interface Household {
  id: string
  languages: string[] | null
  isSimulated: boolean
  isPlaceholder: boolean
}

/** The residents with an active placement in the unit. */
async function householdOf(housingUnitId: string): Promise<Household[]> {
  return db
    .select({
      id: resident.id,
      languages: resident.languages,
      isSimulated: resident.isSimulated,
      isPlaceholder: resident.isPlaceholder,
    })
    .from(placement)
    .innerJoin(resident, eq(resident.id, placement.residentId))
    .where(and(eq(placement.housingUnitId, housingUnitId), eq(placement.status, 'ACTIVE')))
}

/**
 * Mail the household of a just-booked visit, or of one that was called off. Never throws: a failing mail must
 * not undo or fail the booking — the portal card shows it either way.
 */
export async function sendInspectionNotices(
  actor: WorldViewer,
  housingUnitId: string,
  visit: InspectionVisit,
  { cancelled = false }: { cancelled?: boolean } = {},
): Promise<Partial<Record<DeliveryOutcome, number>>> {
  const outcomes: Partial<Record<DeliveryOutcome, number>> = {}
  // A /demo persona's booking is invented: it mails nobody.
  if (viewerWorld(actor)) return outcomes
  const count = (outcome: DeliveryOutcome) => {
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
  }
  const portal = `${getAppUrl()}/portal`
  const periodKey = cancelled
    ? inspectionCancelledPeriodKey(visit)
    : inspectionNoticePeriodKey(visit)
  for (const person of await householdOf(housingUnitId)) {
    // Nobody behind a simulated or placeholder profile reads mail.
    if (person.isSimulated || person.isPlaceholder) continue
    try {
      const words = inspectionNoticeContent(visit, reminderLocale(person.languages), cancelled)
      count(
        await deliverPersonal({
          subscriber: { kind: 'resident', id: person.id },
          list: NOTIFICATION_LISTS.inspection,
          periodKey,
          subject: words.subject,
          content: {
            lang: words.lang,
            dir: words.dir,
            preheader: words.preheader,
            heading: words.heading,
            blocks: [
              { type: 'paragraph', text: words.intro },
              {
                type: 'list',
                items: words.facts.map((fact) => `${fact.label}: ${fact.value}`),
              },
              ...(words.access ? [{ type: 'paragraph' as const, text: words.access }] : []),
              { type: 'button', label: words.action, url: portal },
            ],
            footer: { reason: words.reason },
          },
          unsubscribeLabel: words.unsubscribe,
        }),
      )
    } catch (error) {
      logger.errorWithCause('Inspection notice failed', error, { inspectionId: visit.id })
      count('failed')
    }
  }
  return outcomes
}
