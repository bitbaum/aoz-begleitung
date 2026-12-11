/**
 * The daily cron's SHARED staff alerts (`notifyStaff`): overdue incident
 * follow-ups and overdue check-ins, counted for the REAL world only.
 *
 * Why this module exists: on 2026-12-08 the 08:00 run mailed the team address
 * "93 Check-ins überfällig" — a count that included every invented /demo
 * client. The queries lived inline in the route, which the world guard had
 * allow-listed on the belief that "the notification builders skip simulated
 * subjects"; these two never did. Every query here takes its `where` from a
 * builder below, and `__tests__/staff-alerts-world.test.ts` renders each
 * builder's SQL and fails when the real-world filter is missing.
 *
 * Real world = the unit is real AND any linked person is real. A row that
 * names a simulated person in a real flat (which should not exist) is
 * dropped rather than mailed.
 */
import { and, desc, eq, inArray, isNull, lt, type SQL } from 'drizzle-orm'
import { db, incident, placement, satisfactionCheckIn } from '@/lib/db'
import { getCheckInInterval } from '@/lib/config/checkin-intervals'
import { daysBetween } from '@/lib/utils'
import { optionalResidentIdInWorld, residentIdInWorld, unitIdInWorld } from '@/lib/simulation/world'

/** No viewer: the cron writes to real people, so it reads the real world. */
const REAL = null

/** Severities that deserve a follow-up reminder. */
export const FOLLOW_UP_SEVERITIES = ['MEDIUM', 'HIGH', 'CRITICAL'] as const

/** `where` for unresolved MEDIUM+ incidents past their follow-up date, real world only. */
export function overdueIncidentWhere(now: Date): SQL {
  return and(
    isNull(incident.resolvedAt),
    lt(incident.nextFollowUpDate, now),
    inArray(incident.severity, [...FOLLOW_UP_SEVERITIES]),
    unitIdInWorld(REAL, incident.housingUnitId),
    optionalResidentIdInWorld(REAL, incident.reportedById),
    optionalResidentIdInWorld(REAL, incident.subjectId),
  )!
}

/** `where` for the active placements whose check-in rhythm is watched, real world only. */
export function activeRealPlacementWhere(): SQL {
  return and(
    eq(placement.status, 'ACTIVE'),
    residentIdInWorld(REAL, placement.residentId),
    unitIdInWorld(REAL, placement.housingUnitId),
  )!
}

/** Every `where` this module queries with — the test walks all of them. */
export const STAFF_ALERT_WHERES: Record<string, (now: Date) => SQL> = {
  overdueIncidents: overdueIncidentWhere,
  activePlacements: () => activeRealPlacementWhere(),
}

export async function overdueIncidentFollowUps(now: Date) {
  return db.query.incident.findMany({
    where: overdueIncidentWhere(now),
    with: { housingUnit: { columns: { code: true } } },
    limit: 50,
  })
}

export interface OverdueCheckIn {
  code: string
  supportLevel: string
  lastCheckInDate: Date
  daysSinceLastCheckIn: number
  isOverdue: boolean
}

/**
 * Real, served residents whose last check-in is older than their support
 * level allows. Capped so a runaway dataset cannot blow the route timeout;
 * the cron runs daily and catches any backlog the next day.
 */
export async function overdueCheckIns(): Promise<OverdueCheckIn[]> {
  const activePlacements = await db.query.placement.findMany({
    where: activeRealPlacementWhere(),
    with: {
      resident: { columns: { code: true, supportLevel: true, isPlaceholder: true } },
      checkIns: { orderBy: [desc(satisfactionCheckIn.createdAt)], limit: 1 },
    },
    limit: 1000,
  })

  return (
    activePlacements
      // A placeholder has nobody behind it to check in with — same rule as
      // the dashboard queue. @see lib/analytics/real-data.ts servedRows
      .filter((p) => !p.resident.isPlaceholder)
      .map((p) => {
        const lastCheckIn = p.checkIns[0]?.createdAt || p.startDate
        const daysSince = daysBetween(lastCheckIn)
        const threshold = getCheckInInterval(p.resident.supportLevel)
        return {
          code: p.resident.code,
          supportLevel: p.resident.supportLevel,
          lastCheckInDate: lastCheckIn,
          daysSinceLastCheckIn: daysSince,
          isOverdue: daysSince > threshold,
        }
      })
      .filter((r) => r.isOverdue)
  )
}
