/**
 * Insurances and permits that are running out.
 *
 * The half of the client-facts feature that closes the original complaint:
 * "my insurance has to be extended every 6 months, and for that I need to
 * write my Betreuerin." Recording the date lets a client SEE it; this is what
 * makes the date reach the person who can act before it lapses.
 *
 * IT IS BOTH IN-APP AND EMAIL, and the split is not arbitrary.
 *
 * In-app is the detail: `expiringFacts` feeds the dashboard and the approvals
 * queue, where `mayReadFact` decides per signed-in person which facts they may
 * see at all. Email is a POINTER ONLY — a count and a link — because
 * `notifyStaff` writes to one shared address and cannot honour that policy.
 * See `renewalReminder` in `lib/email/templates.ts`.
 *
 * ⚠️ The email half was DEFERRED, then forgotten, and this comment is why it
 * is worth recording. The original version of this file argued that email was
 * impossible here: `STAFF_EMAIL_RECIPIENTS` was unset on the live box, so
 * `notifyStaff()` returned false without sending. That was true when written
 * and stopped being true the same week, when the variable was set and delivery
 * verified. What survived was `isMilestoneDay` — exported, tested, and called
 * by nothing, the cooldown rule for a reminder that never fired. A constraint
 * written into a comment outlives the constraint itself; when the blocker is
 * an environment variable, say so where someone will trip over it.
 */

import { and, asc, eq, inArray, isNotNull, lte, ne, sql } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { careAssignment, clientInsurance, clientPermit, db, resident } from '@/lib/db'
import { firstAbout, type Queue, type QueuePage } from '@/lib/inbox/queue'
import { residentIdInWorld, type WorldViewer } from '@/lib/simulation/world'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'

import { daysUntil, RENEWAL_NOTICE_DAYS, type ClientFactKind } from './policy'

export interface ExpiringFact {
  id: string
  kind: Extract<ClientFactKind, 'INSURANCE' | 'PERMIT'>
  resident: { id: string; code: string; displayName: string | null }
  /** What is running out — the insurer's name, or the permit letter. */
  label: string
  validUntil: Date
  /** Negative once it has lapsed. */
  daysLeft: number
  status: string
}

/**
 * Everything expiring inside the notice window, and everything already lapsed,
 * most urgent first.
 *
 * Health contacts are absent by construction: a dentist does not expire. Only
 * the two dated kinds can appear here, which is why `kind` is narrowed rather
 * than reusing `ClientFactKind` whole — a future dated fact has to opt in
 * deliberately instead of arriving here by accident.
 *
 * Only the viewer's world. No viewer (the cron, the digest) means the real
 * world: an invented client's permit never mails a real colleague. An entry
 * staff sent back is wrong, not running out, and nobody renews a paper for
 * somebody who has left.
 */
export async function expiringFacts(
  now: Date,
  viewer?: WorldViewer | null,
): Promise<ExpiringFact[]> {
  return (await expiringQueue(now, viewer, {})).rows
}

/**
 * The same, narrowed to what one colleague may read: only these kinds, only
 * the clients of `clientsOf`, only this one entry, only a page of them.
 */
export async function expiringQueue(
  now: Date,
  viewer: WorldViewer | null | undefined,
  {
    kinds = ['INSURANCE', 'PERMIT'],
    clientsOf,
    id,
    page,
  }: {
    kinds?: readonly ClientFactKind[]
    clientsOf?: string
    id?: string
    page?: QueuePage
  },
): Promise<Queue<ExpiringFact>> {
  const horizon = new Date(now.getTime() + RENEWAL_NOTICE_DAYS * 24 * 60 * 60 * 1000)

  const concerns = (residentId: PgColumn) =>
    and(
      residentIdInWorld(viewer, residentId),
      inArray(
        residentId,
        db
          .select({ id: resident.id })
          .from(resident)
          .where(inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES])),
      ),
      clientsOf === undefined
        ? undefined
        : inArray(
            residentId,
            db
              .select({ id: careAssignment.residentId })
              .from(careAssignment)
              .where(eq(careAssignment.staffId, clientsOf)),
          ),
    )
  const insuranceWhere = and(
    kinds.includes('INSURANCE') ? undefined : sql`false`,
    id === undefined ? undefined : eq(clientInsurance.id, id),
    isNotNull(clientInsurance.validUntil),
    lte(clientInsurance.validUntil, horizon),
    ne(clientInsurance.status, 'REJECTED'),
    concerns(clientInsurance.residentId),
  )
  const permitWhere = and(
    kinds.includes('PERMIT') ? undefined : sql`false`,
    id === undefined ? undefined : eq(clientPermit.id, id),
    isNotNull(clientPermit.validUntil),
    lte(clientPermit.validUntil, horizon),
    ne(clientPermit.status, 'REJECTED'),
    concerns(clientPermit.residentId),
  )
  const about = (column: PgColumn) => (page ? firstAbout(page, column) : [])

  const [insurances, permits, insuranceTotal, permitTotal] = await Promise.all([
    db.query.clientInsurance.findMany({
      where: insuranceWhere,
      columns: { id: true, insurerName: true, validUntil: true, status: true },
      with: { resident: { columns: RESIDENT_NAME_SELECT } },
      orderBy: [...about(clientInsurance.residentId), asc(clientInsurance.validUntil)],
      limit: page?.limit,
    }),
    db.query.clientPermit.findMany({
      where: permitWhere,
      columns: { id: true, type: true, validUntil: true, status: true },
      with: { resident: { columns: RESIDENT_NAME_SELECT } },
      orderBy: [...about(clientPermit.residentId), asc(clientPermit.validUntil)],
      limit: page?.limit,
    }),
    page ? db.$count(clientInsurance, insuranceWhere) : 0,
    page ? db.$count(clientPermit, permitWhere) : 0,
  ])

  const facts: ExpiringFact[] = [
    ...insurances.map((row) => ({
      id: row.id,
      kind: 'INSURANCE' as const,
      resident: row.resident,
      label: row.insurerName,
      validUntil: row.validUntil!,
      daysLeft: daysUntil(row.validUntil, now) ?? 0,
      status: row.status,
    })),
    ...permits.map((row) => ({
      id: row.id,
      kind: 'PERMIT' as const,
      resident: row.resident,
      label: row.type,
      validUntil: row.validUntil!,
      daysLeft: daysUntil(row.validUntil, now) ?? 0,
      status: row.status,
    })),
  ]

  // Most urgent first, so an already-lapsed insurance outranks one with a
  // month to go. Ties broken by name for a stable order between renders.
  facts.sort((a, b) => a.daysLeft - b.daysLeft || a.resident.code.localeCompare(b.resident.code))
  return page
    ? { rows: facts.slice(0, page.limit), total: insuranceTotal + permitTotal }
    : { rows: facts, total: facts.length }
}

/**
 * The days-out at which a reminder is worth SAYING something again.
 *
 * A daily message for sixty days is how a warning becomes wallpaper — this
 * codebase already learned that alerts need a cooldown per subject rather than
 * per detection. Firing only on these crossings needs no `lastNotifiedAt`
 * column and no state at all: the check runs daily, so each milestone happens
 * exactly once per document.
 *
 * 60 is the notice window opening, 30 and 14 are "book the appointment now",
 * 7 and 1 are the last honest chances, 0 is the day it lapses.
 */
export const RENEWAL_MILESTONE_DAYS: readonly number[] = [60, 30, 14, 7, 1, 0]

/** Whether today is a day this document deserves to be raised again. */
export function isMilestoneDay(daysLeft: number): boolean {
  return RENEWAL_MILESTONE_DAYS.includes(daysLeft)
}
