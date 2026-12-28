/**
 * When somebody was last asked how they are, and whose turn it is: worked out
 * in the database, by the same intervals the app reads.
 */
import { QueryBuilder } from 'drizzle-orm/pg-core'
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { CHECK_IN_INTERVALS, VERY_OVERDUE_THRESHOLD_DAYS } from '@/lib/config/checkin-intervals'
import { db, housingUnit, placement, resident, satisfactionCheckIn } from '@/lib/db'
import { firstAbout, queueOf, totalRows, type Queue, type QueuePage } from '@/lib/inbox/queue'
import { residentWorldFilter, type WorldViewer } from '@/lib/simulation/world'

const SECONDS_PER_DAY = 24 * 60 * 60
/** «Diese Woche»: how far ahead the next conversations are shown. */
const SOON_DAYS = 7

/** The days a client may go without a conversation. */
export const intervalDays = sql<number>`${sql.join(
  [
    sql`case ${resident.supportLevel}`,
    ...Object.entries(CHECK_IN_INTERVALS).map(
      ([level, days]) => sql`when ${level} then ${sql.raw(String(days))}`,
    ),
    sql`else ${sql.raw(String(CHECK_IN_INTERVALS.STANDARD))} end`,
  ],
  sql` `,
)}`.mapWith(Number)

/** Active placements with the day somebody last asked how it goes. */
export const lastSeen = new QueryBuilder().$with('last_seen').as((qb) =>
  qb
    .select({
      placementId: sql<string>`${placement.id}`.as('placement_id'),
      residentId: placement.residentId,
      housingUnitId: placement.housingUnitId,
      at: sql<Date>`coalesce(max(${satisfactionCheckIn.createdAt}), ${placement.startDate})`.as(
        'at',
      ),
    })
    .from(placement)
    .leftJoin(satisfactionCheckIn, eq(satisfactionCheckIn.placementId, placement.id))
    .where(eq(placement.status, 'ACTIVE'))
    .groupBy(placement.id),
)

/** Whole days since then, a begun day counted: `daysSinceCeil` as SQL. */
export const daysSinceSeen = (now: Date) =>
  sql<number>`coalesce(ceil(extract(epoch from (${now.toISOString()}::timestamp - ${lastSeen.at})) / ${sql.raw(String(SECONDS_PER_DAY))}), 0)`.mapWith(
    Number,
  )

export interface CheckInDue {
  id: string
  residentId: string
  residentCode: string
  residentDisplayName: string | null
  unitCode: string
  supportLevel: string
  daysSinceLastCheckIn: number
  daysUntilDue: number
  isVeryOverdue: boolean
}

/** Conversations that are late, and those that come up this week. */
export async function checkInQueues(
  viewer: WorldViewer,
  now: Date,
  page: QueuePage,
): Promise<{ overdue: Queue<CheckInDue>; soon: Queue<CheckInDue>; people: number }> {
  const days = daysSinceSeen(now)
  // A placeholder's flat is real, but nobody lives behind the profile yet, so
  // a conversation with them is not a task. @see lib/analytics/real-data.ts
  const served = and(residentWorldFilter(viewer), eq(resident.isPlaceholder, false))
  const select = () =>
    db
      .with(lastSeen)
      .select({
        total: totalRows,
        id: lastSeen.placementId,
        residentId: resident.id,
        residentCode: resident.code,
        residentDisplayName: resident.displayName,
        unitCode: housingUnit.code,
        supportLevel: resident.supportLevel,
        interval: intervalDays,
        daysSinceLastCheckIn: days,
      })
      .from(lastSeen)
      .innerJoin(resident, eq(resident.id, lastSeen.residentId))
      .innerJoin(housingUnit, eq(housingUnit.id, lastSeen.housingUnitId))
      .$dynamic()

  const [late, soon, people] = await Promise.all([
    select()
      .where(and(served, sql`${days} > ${intervalDays}`))
      .orderBy(...firstAbout(page, resident.id), desc(days), asc(resident.id))
      .limit(page.limit),
    select()
      .where(and(served, sql`${intervalDays} - ${days} between 0 and ${SOON_DAYS}`))
      .orderBy(asc(sql`${intervalDays} - ${days}`), asc(resident.id))
      .limit(page.limit),
    db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(placement)
      .innerJoin(resident, eq(resident.id, placement.residentId))
      .where(and(served, eq(placement.status, 'ACTIVE'))),
  ])

  const asDue = ({ interval, ...row }: Omit<(typeof late)[number], 'total'>): CheckInDue => ({
    ...row,
    supportLevel: row.supportLevel ?? 'STANDARD',
    daysUntilDue: interval - row.daysSinceLastCheckIn,
    isVeryOverdue: row.daysSinceLastCheckIn > interval + VERY_OVERDUE_THRESHOLD_DAYS,
  })
  return {
    overdue: queueOf(late, asDue),
    soon: queueOf(soon, asDue),
    people: people[0]?.total ?? 0,
  }
}
