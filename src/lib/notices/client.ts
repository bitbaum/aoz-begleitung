/**
 * Tell a client that something about them was decided or answered: a line on
 * their home, and at most one mail a day saying that something waits. Call it
 * after the change is saved; it never throws, because the change stands.
 */
import { and, desc, eq, gte, isNull } from 'drizzle-orm'
import { getAppUrl } from '@/lib/config/app-url'
import { CLIENT_NOTICE_DAYS, type ClientNoticeKind } from '@/lib/config/client-notices'
import { clientNotice, db, resident } from '@/lib/db'
import { createTranslator, LOCALES } from '@/lib/i18n'
import { logger } from '@/lib/logger'
import { deliverPersonal } from '@/lib/notifications/deliver'
import { reminderLocale } from '@/lib/notifications/expiry-reminders'
import { NOTIFICATION_LISTS } from '@/lib/notifications/lists'
import { getDateDaysAgo } from '@/lib/utils'

export async function tellClient(
  residentId: string | null | undefined,
  kind: ClientNoticeKind,
  subjectId: string,
): Promise<void> {
  if (!residentId) return
  try {
    const now = new Date()
    await db
      .insert(clientNotice)
      .values({ residentId, kind, subjectId, createdAt: now })
      .onConflictDoUpdate({
        target: [clientNotice.residentId, clientNotice.kind, clientNotice.subjectId],
        set: { createdAt: now, seenAt: null },
      })
    await mailWhatWaits(residentId, now)
  } catch (error) {
    logger.errorWithCause('Telling the client failed', error, { kind })
  }
}

/**
 * One mail a day at most, saying that something waits. Never what it is about:
 * the mail is read on a lock screen.
 */
export async function mailWhatWaits(residentId: string, now = new Date()): Promise<void> {
  const person = await db.query.resident.findFirst({
    where: eq(resident.id, residentId),
    columns: { languages: true, isPlaceholder: true },
  })
  if (!person || person.isPlaceholder) return
  const locale = reminderLocale(person.languages ?? [])
  const t = createTranslator(locale)
  await deliverPersonal({
    subscriber: { kind: 'resident', id: residentId },
    list: NOTIFICATION_LISTS.updates,
    periodKey: `update:${now.toISOString().slice(0, 10)}`,
    subject: t('notify.update.subject'),
    content: {
      lang: LOCALES[locale].intlTag,
      dir: LOCALES[locale].dir,
      preheader: t('notify.update.body'),
      heading: t('notify.update.subject'),
      blocks: [
        { type: 'paragraph', text: t('notify.update.body') },
        { type: 'button', label: t('notify.update.action'), url: `${getAppUrl()}/portal` },
      ],
      footer: { reason: t('notify.update.reason') },
    },
    unsubscribeLabel: t('notify.tandem.unsubscribe'),
  })
}

const unseenWhere = (residentId: string) =>
  and(
    eq(clientNotice.residentId, residentId),
    isNull(clientNotice.seenAt),
    gte(clientNotice.createdAt, getDateDaysAgo(CLIENT_NOTICE_DAYS)),
  )

export async function unseenNotices(residentId: string) {
  return db.query.clientNotice.findMany({
    where: unseenWhere(residentId),
    orderBy: [desc(clientNotice.createdAt)],
    columns: { id: true, kind: true },
  })
}

export async function unseenNoticeCount(residentId: string): Promise<number> {
  return db.$count(clientNotice, unseenWhere(residentId))
}
