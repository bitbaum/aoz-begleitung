/**
 * Chore reminders to the person whose turn it is — on the due day, and ONCE
 * when overdue. Rides on the daily cron (`/api/cron/notifications`), no timer
 * of its own; the round's ids make each reminder once-only
 * (`NotificationDelivery` via `deliverPersonal`), so a rerun never mails twice.
 *
 * In the person's language (`reminderLocale`), with a working unsubscribe
 * (`NOTIFICATION_LISTS.chores`). Simulated and placeholder people get nothing;
 * nor does anyone without a confirmed address (`deliverPersonal` again).
 * The portal shows the same round on the home page and the chores page; mail
 * is the nudge for someone who does not open the portal every day.
 */
import { and, eq, inArray, lte } from 'drizzle-orm'
import { getAppUrl } from '@/lib/config/app-url'
import { choreOccurrence, db, householdTask, resident } from '@/lib/db'
import { createTranslator, LOCALES, type LocaleId } from '@/lib/i18n'
import { dayText, fill } from '@/lib/i18n/chore-turn-labels'
import { deliverPersonal, type DeliveryOutcome } from '@/lib/notifications/deliver'
import { reminderLocale } from '@/lib/notifications/expiry-reminders'
import { NOTIFICATION_LISTS } from '@/lib/notifications/lists'
import { zurichDay } from './adapt'
import { flatsWithStandingTasks, reconcileFlat } from './standing'

export type ChoreReminderKind = 'due' | 'overdue'

/** Pure: which reminder (if any) a round deserves today. */
export function reminderKind(
  round: { status: string; dueDate: string; assignedResidentId: string | null },
  today: string,
): ChoreReminderKind | null {
  if (round.status !== 'OPEN' || !round.assignedResidentId) return null
  if (round.dueDate === today) return 'due'
  if (round.dueDate < today) return 'overdue'
  return null
}

/** Pure: once per round, person and kind — a new person after a swap gets their own. */
export function reminderPeriodKey(roundId: string, kind: ChoreReminderKind): string {
  return `chore:${roundId}:${kind}`
}

/** Pure: the words of one reminder, in one language. */
export function choreReminderContent(
  round: { title: string; dueDate: string },
  kind: ChoreReminderKind,
  locale: LocaleId,
) {
  const t = createTranslator(locale)
  const tag = LOCALES[locale].intlTag
  return {
    subject: t('notify.chore.subject'),
    lang: tag,
    dir: LOCALES[locale].dir,
    preheader: t('notify.chore.preheader'),
    heading: t(kind === 'due' ? 'notify.chore.dueHeading' : 'notify.chore.overdueHeading'),
    body:
      kind === 'due'
        ? fill(t('notify.chore.dueBody'), round.title)
        : fill(t('notify.chore.overdueBody'), round.title, dayText(round.dueDate, tag)),
    action: t('notify.chore.action'),
    reason: t('notify.chore.reason'),
    unsubscribe: t('notify.unsubscribe'),
  }
}

/**
 * The cron's part: bring every flat with standing tasks up to date (rounds
 * missed, handed on, created), then remind today's and overdue holders.
 */
export async function runChoreDay(now: Date): Promise<{
  flats: number
  actions: number
  reminders: Partial<Record<DeliveryOutcome, number>>
}> {
  let actions = 0
  const flats = await flatsWithStandingTasks()
  for (const flatId of flats) {
    actions += (await reconcileFlat(flatId, now)).length
  }

  const today = zurichDay(now)
  const rounds = await db
    .select({
      id: choreOccurrence.id,
      taskId: choreOccurrence.taskId,
      dueDate: choreOccurrence.dueDate,
      status: choreOccurrence.status,
      assignedResidentId: choreOccurrence.assignedResidentId,
      title: householdTask.title,
    })
    .from(choreOccurrence)
    .innerJoin(householdTask, eq(choreOccurrence.taskId, householdTask.id))
    .where(and(eq(choreOccurrence.status, 'OPEN'), lte(choreOccurrence.dueDate, today)))

  const due = rounds.flatMap((round) => {
    const kind = reminderKind(round, today)
    return kind ? [{ round, kind }] : []
  })
  const reminders: Partial<Record<DeliveryOutcome, number>> = {}
  if (due.length === 0) return { flats: flats.length, actions, reminders }

  const people = await db
    .select({
      id: resident.id,
      languages: resident.languages,
      isSimulated: resident.isSimulated,
      isPlaceholder: resident.isPlaceholder,
    })
    .from(resident)
    .where(inArray(resident.id, [...new Set(due.map((d) => d.round.assignedResidentId!))]))
  const byId = new Map(people.map((p) => [p.id, p]))

  for (const { round, kind } of due) {
    const person = byId.get(round.assignedResidentId!)
    // Nobody behind a simulated or placeholder profile reads mail.
    if (!person || person.isSimulated || person.isPlaceholder) continue
    const words = choreReminderContent(round, kind, reminderLocale(person.languages))
    const outcome = await deliverPersonal({
      subscriber: { kind: 'resident', id: person.id },
      list: NOTIFICATION_LISTS.chores,
      periodKey: reminderPeriodKey(round.id, kind),
      subject: words.subject,
      content: {
        lang: words.lang,
        dir: words.dir,
        preheader: words.preheader,
        heading: words.heading,
        blocks: [
          { type: 'paragraph', text: words.body },
          {
            type: 'button',
            label: words.action,
            url: `${getAppUrl()}/portal/chores/${round.taskId}`,
          },
        ],
        footer: { reason: words.reason },
      },
      unsubscribeLabel: words.unsubscribe,
    })
    reminders[outcome] = (reminders[outcome] ?? 0) + 1
  }
  return { flats: flats.length, actions, reminders }
}
