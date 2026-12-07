/**
 * Unsubscribe links for personal mail, signed with mail-kit's
 * `signUnsubscribe`: a token names the identity (`staff:<id>` /
 * `resident:<id>`, never an address) and the list. The secret is
 * NOTIFICATIONS_UNSUBSCRIBE_SECRET, falling back to BETTER_AUTH_SECRET; with
 * neither, no personal mail is sent (a mail without a working unsubscribe is
 * not sent at all).
 */
import { signUnsubscribe, verifyUnsubscribe } from '@bitbaum/mail-kit'
import { getAppUrl } from '@/lib/config/app-url'
import { isNotificationList, type NotificationList, type SubjectKind } from './lists'

type Env = Record<string, string | undefined>

export function unsubscribeSecret(env: Env = process.env): string | null {
  return env.NOTIFICATIONS_UNSUBSCRIBE_SECRET?.trim() || env.BETTER_AUTH_SECRET?.trim() || null
}

export interface Subscriber {
  kind: SubjectKind
  id: string
}

export function unsubscribeToken(
  subscriber: Subscriber,
  list: NotificationList,
  env: Env = process.env,
): string | null {
  const secret = unsubscribeSecret(env)
  if (!secret) return null
  return signUnsubscribe(secret, { user: `${subscriber.kind}:${subscriber.id}`, list })
}

/** The person and list a token names, or null for anything forged or malformed. */
export function readUnsubscribeToken(
  token: string,
  env: Env = process.env,
): { subscriber: Subscriber; list: NotificationList } | null {
  const secret = unsubscribeSecret(env)
  if (!secret || !token) return null
  const subject = verifyUnsubscribe(secret, token)
  if (!subject || !isNotificationList(subject.list)) return null
  const split = subject.user.indexOf(':')
  const kind = subject.user.slice(0, split)
  const id = subject.user.slice(split + 1)
  if ((kind !== 'staff' && kind !== 'resident') || !id) return null
  return { subscriber: { kind, id }, list: subject.list }
}

/** The page a person lands on from the mail (it asks before acting: link scanners click). */
export function unsubscribePageUrl(token: string): string {
  return `${getAppUrl()}/abmelden?t=${encodeURIComponent(token)}`
}

/** The one-click endpoint for the List-Unsubscribe header (RFC 8058, POST only). */
export function unsubscribeOneClickUrl(token: string): string {
  return `${getAppUrl()}/api/notifications/unsubscribe?t=${encodeURIComponent(token)}`
}
