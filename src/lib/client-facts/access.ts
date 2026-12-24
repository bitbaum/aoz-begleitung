/**
 * Turning "who is asking" into the seats they hold for one particular client.
 *
 * The policy in `policy.ts` is pure and takes seats as data; this is the only
 * place that goes to the database for them. Keeping the split means the rules
 * about who may see a person's insurance are testable without a database, and
 * the query that feeds them has one home rather than one per page.
 */

import { and, eq, inArray, notInArray, or, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

import { getCurrentUser } from '@/lib/auth'
import { STAFF_ROLE_CARE_DOMAIN, type CareRoleId } from '@/lib/config/care'
import { careAssignment, db, user } from '@/lib/db'

import { CLIENT_FACT_REVIEWERS } from './policy'

export interface StaffViewer {
  userId: string
  /** OWN_DOMAIN or ALL_DOMAINS, read from the row on every request. */
  scope: string
  role: string
  /** The viewer's world (a /demo persona is simulated). @see lib/simulation/world.ts */
  isSimulated: boolean
}

/**
 * The signed-in staff member, or null.
 *
 * `scope` comes from the user row rather than the JWT, matching the rule the
 * rest of the product follows: privileges in a token go stale, and revoking
 * oversight must take effect on the next request, not at expiry.
 */
export async function staffViewerFor(): Promise<StaffViewer | null> {
  const user = await getCurrentUser()
  if (!user) return null
  return {
    userId: user.id,
    scope: user.scope,
    role: user.role,
    isSimulated: user.isSimulated === true,
  }
}

/** The care seats this staff member holds for this client. */
export async function seatsForClient(staffId: string, residentId: string): Promise<CareRoleId[]> {
  const rows = await db
    .select({ role: careAssignment.role })
    .from(careAssignment)
    .where(and(eq(careAssignment.staffId, staffId), eq(careAssignment.residentId, residentId)))

  return rows.map((row) => row.role)
}

/** Clients for whom somebody who still works here holds a reviewing seat. */
function coveredClients(where?: SQL) {
  return db
    .select({ id: careAssignment.residentId })
    .from(careAssignment)
    .innerJoin(user, eq(user.id, careAssignment.staffId))
    .where(
      and(inArray(careAssignment.role, [...CLIENT_FACT_REVIEWERS]), eq(user.active, true), where),
    )
}

/**
 * The seats that count for a client's own entries.
 *
 * A client nobody accompanies yet, or whose Betreuerin has left, still enters
 * an insurance and waits. Until a reviewing seat is filled, every colleague of
 * a reviewing domain may see and review it, as if they held the seat.
 */
export async function factSeatsForClient(
  viewer: { userId: string; role: string },
  residentId: string,
): Promise<CareRoleId[]> {
  const seats = await seatsForClient(viewer.userId, residentId)
  const own = ownSeat(viewer.role)
  if (!own || seats.includes(own) || !CLIENT_FACT_REVIEWERS.includes(own)) return seats
  const covered = await coveredClients(eq(careAssignment.residentId, residentId)).limit(1)
  return covered.length > 0 ? seats : [...seats, own]
}

/**
 * The same rule as a `where`: the clients whose entries this colleague reviews.
 * Not correlated on purpose: `db.query` renames the outer table and leaves the
 * columns inside a subquery alone.
 */
export function clientsToReview(staffId: string, residentIdColumn: PgColumn): SQL | undefined {
  return or(
    inArray(
      residentIdColumn,
      db
        .select({ id: careAssignment.residentId })
        .from(careAssignment)
        .where(
          and(
            eq(careAssignment.staffId, staffId),
            inArray(careAssignment.role, [...CLIENT_FACT_REVIEWERS]),
          ),
        ),
    ),
    notInArray(residentIdColumn, coveredClients()),
  )
}

/**
 * The seat a staff member holds by virtue of their ROLE, for the queue query.
 *
 * A queue cannot ask "which seats do I hold for each of 400 clients" per row,
 * so it filters by assignment; this is what says which domain that person's
 * own role corresponds to. Derived from `STAFF_ROLE_CARE_DOMAIN` rather than
 * restated — the bijection between a staff role and a care domain has one
 * definition in this codebase and must keep having one.
 */
export function ownSeat(role: string): CareRoleId | undefined {
  return STAFF_ROLE_CARE_DOMAIN[role as keyof typeof STAFF_ROLE_CARE_DOMAIN]
}
