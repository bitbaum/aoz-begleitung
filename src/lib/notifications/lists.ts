/**
 * The kinds of PERSONAL mail this product sends (B9, B10), each one a list a
 * person can leave on its own. Shared mail to the team address
 * (`notifyStaff`) is not a list: it stays the fallback for everything.
 */
export const NOTIFICATION_LISTS = {
  /** Weekly, per staff member: what changed for MY clients / my desk. */
  digest: 'digest',
  /** A client's own insurance and permit dates, in their language. */
  expiry: 'expiry',
  /** A resident's notice of an inspection visit booked in their flat (S3). */
  inspection: 'inspection',
  /** A new message in one's tandem pair thread — at most one mail a day per tandem. */
  tandem: 'tandem',
  /** A client's own turn on a household task: due today, and once when overdue. */
  chores: 'chores',
  /** F4: weekly, to a client: up to five free-time offers that fit, with reasons. */
  freizeit: 'freizeit',
} as const

export type NotificationList = (typeof NOTIFICATION_LISTS)[keyof typeof NOTIFICATION_LISTS]

export type SubjectKind = 'staff' | 'resident'

export function isNotificationList(value: string): value is NotificationList {
  return (Object.values(NOTIFICATION_LISTS) as string[]).includes(value)
}

/** The day the weekly digest goes out with the daily cron (1 = Monday, UTC). */
export const DIGEST_WEEKDAY = 1

export function isDigestDay(now: Date): boolean {
  return now.getUTCDay() === DIGEST_WEEKDAY
}

/** ISO-8601 week key ('2026-W50'): one digest per person per week, whatever reruns. */
export function isoWeekKey(now: Date): string {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7)
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}
