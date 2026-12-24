/**
 * Send ONE personal mail, at most once, to a person who still wants it.
 *
 * Order matters and each step fails closed:
 *  1. the person left this list → nothing;
 *  2. no confirmed address, or a simulated person → nothing;
 *  3. no unsubscribe secret → nothing (no mail without a working unsubscribe);
 *  4. the delivery row is CLAIMED before sending (unique per person, list and
 *     period), so a rerun of the cron cannot send twice; a failed send gives
 *     the claim back so tomorrow's run may try again.
 */
import { and, eq } from 'drizzle-orm'
import { listUnsubscribeHeaders, renderMail, type MailContent } from '@bitbaum/mail-kit'
import { BRAND } from '@/lib/config/brand'
import { getAppUrl } from '@/lib/config/app-url'
import { db, notificationDelivery, notificationOptOut } from '@/lib/db'
import { sendEmail } from '@/lib/email/service'
import { EMAIL_COLORS } from '@/lib/email/tokens'
import type { NotificationList } from './lists'
import { accountEmailFor } from './recipients'
import {
  unsubscribeOneClickUrl,
  unsubscribePageUrl,
  unsubscribeToken,
  type Subscriber,
} from './unsubscribe'

export type DeliveryOutcome = 'sent' | 'opted_out' | 'no_address' | 'already_sent' | 'failed'

/** The product's mail brand: near-black action colour, like the product. */
export function mailBrand() {
  return {
    name: BRAND.productName,
    url: getAppUrl(),
    accent: EMAIL_COLORS.text,
    onAccent: EMAIL_COLORS.onAccent,
  }
}

export async function hasOptedOut(subscriber: Subscriber, list: NotificationList) {
  const row = await db.query.notificationOptOut.findFirst({
    where: and(
      eq(notificationOptOut.subjectKind, subscriber.kind),
      eq(notificationOptOut.subjectId, subscriber.id),
      eq(notificationOptOut.list, list),
    ),
    columns: { id: true },
  })
  return row !== undefined
}

export async function optOut(subscriber: Subscriber, list: NotificationList): Promise<void> {
  await db
    .insert(notificationOptOut)
    .values({ subjectKind: subscriber.kind, subjectId: subscriber.id, list })
    .onConflictDoNothing()
}

export async function optIn(subscriber: Subscriber, list: NotificationList): Promise<void> {
  await db
    .delete(notificationOptOut)
    .where(
      and(
        eq(notificationOptOut.subjectKind, subscriber.kind),
        eq(notificationOptOut.subjectId, subscriber.id),
        eq(notificationOptOut.list, list),
      ),
    )
}

/** The lists this person has left. */
export async function listsLeft(subscriber: Subscriber): Promise<string[]> {
  const rows = await db.query.notificationOptOut.findMany({
    where: and(
      eq(notificationOptOut.subjectKind, subscriber.kind),
      eq(notificationOptOut.subjectId, subscriber.id),
    ),
    columns: { list: true },
  })
  return rows.map((row) => row.list)
}

export interface PersonalMail {
  subscriber: Subscriber
  list: NotificationList
  /** What this mail is about, for once-only delivery ('2026-W50', 'permit:<id>:30'). */
  periodKey: string
  /** Never a sensitive fact: subjects are read on lock screens. */
  subject: string
  /** Everything but the footer's unsubscribe, which is added here. */
  content: Omit<MailContent, 'footer'> & { footer: Omit<MailContent['footer'], 'unsubscribe'> }
  unsubscribeLabel: string
}

export async function deliverPersonal(mail: PersonalMail): Promise<DeliveryOutcome> {
  const { subscriber, list, periodKey } = mail
  if (await hasOptedOut(subscriber, list)) return 'opted_out'
  const to = await accountEmailFor(subscriber)
  if (!to) return 'no_address'
  const token = unsubscribeToken(subscriber, list)
  if (!token) return 'no_address'

  const [claimed] = await db
    .insert(notificationDelivery)
    .values({ subjectKind: subscriber.kind, subjectId: subscriber.id, list, periodKey })
    .onConflictDoNothing()
    .returning({ id: notificationDelivery.id })
  if (!claimed) return 'already_sent'

  const rendered = renderMail(mailBrand(), {
    ...mail.content,
    footer: {
      ...mail.content.footer,
      unsubscribe: { label: mail.unsubscribeLabel, url: unsubscribePageUrl(token) },
    },
  })
  // The mail client's own button needs https (mail-kit refuses anything
  // else); a local http dev server still gets the footer link.
  const oneClick = unsubscribeOneClickUrl(token)
  const sent = await sendEmail([to], mail.subject, rendered.html, {
    text: rendered.text,
    headers: oneClick.startsWith('https://') ? listUnsubscribeHeaders(oneClick) : undefined,
  })
  if (!sent) {
    await db.delete(notificationDelivery).where(eq(notificationDelivery.id, claimed.id))
    return 'failed'
  }
  return 'sent'
}
