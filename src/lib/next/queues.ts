/**
 * The queues of a desk that live in one table each. Every one answers the same
 * two questions, in the database: which have waited longest, and how many are
 * there. @see lib/inbox/queue.ts
 */
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, max, sql } from 'drizzle-orm'
import type { UnplacedResident } from '@/components/dashboard/types'
import {
  DISPLAY_LIMITS,
  INCIDENT_SEVERITY_WEIGHTS,
  PROBLEM_DETECTION,
} from '@/lib/config/thresholds'
import {
  conflictAgreement,
  db,
  housingUnit,
  incident,
  maintenanceRequest,
  placement,
  resident,
  transferRequest,
} from '@/lib/db'
import { firstAbout, queueOf, totalRows, type Queue, type QueuePage } from '@/lib/inbox/queue'
import { REPAIR_PATIENCE } from '@/lib/next/steps'
import { residentWorldFilter, unitWorldFilter, type WorldViewer } from '@/lib/simulation/world'
import { daysSinceCeil, getDateDaysAgo } from '@/lib/utils'
import { residentName } from '@/lib/utils/resident-name'

/** People in care without a room, who came first first. */
export async function unplacedQueue(
  viewer: WorldViewer,
  page: QueuePage,
): Promise<Queue<UnplacedResident>> {
  const rows = await db
    .select({
      total: totalRows,
      id: resident.id,
      code: resident.code,
      displayName: resident.displayName,
      createdAt: resident.createdAt,
    })
    .from(resident)
    .where(and(eq(resident.status, 'ACTIVE'), residentWorldFilter(viewer)))
    .orderBy(...firstAbout(page, resident.id), asc(resident.createdAt))
    .limit(page.limit)
  return queueOf(rows, (person) => person)
}

/** Open critical incidents. They never age out of sight. */
export async function criticalQueue(viewer: WorldViewer, now: Date, page: QueuePage) {
  const rows = await db
    .select({
      total: totalRows,
      id: incident.id,
      type: incident.type,
      date: incident.date,
      unitId: housingUnit.id,
      unitCode: housingUnit.code,
    })
    .from(incident)
    .innerJoin(housingUnit, eq(housingUnit.id, incident.housingUnitId))
    .where(
      and(eq(incident.severity, 'CRITICAL'), isNull(incident.resolvedAt), unitWorldFilter(viewer)),
    )
    .orderBy(desc(incident.date))
    .limit(page.limit)
  return queueOf(rows, ({ date, ...row }) => ({
    ...row,
    daysSinceCreated: daysSinceCeil(date, now),
  }))
}

/** Homes with several conflicts lately, by weight, and the days without any. */
export async function conflictPicture(viewer: WorldViewer, now: Date) {
  const lately = and(
    eq(incident.category, 'INTERPERSONAL'),
    gte(incident.date, getDateDaysAgo(PROBLEM_DETECTION.recentIncidentsDays)),
    unitWorldFilter(viewer),
  )
  const weight = sql<number>`sum(${sql.join(
    [
      sql`case ${incident.severity}`,
      ...Object.entries(INCIDENT_SEVERITY_WEIGHTS).map(
        ([severity, points]) => sql`when ${severity} then ${sql.raw(String(points))}`,
      ),
      sql`else 1 end`,
    ],
    sql` `,
  )})`.mapWith(Number)

  const [problemUnits, [latest]] = await Promise.all([
    db
      .select({
        id: housingUnit.id,
        code: housingUnit.code,
        incidentCount: count(),
        problemScore: weight,
        unresolvedCount:
          sql<number>`count(*) filter (where ${incident.resolvedAt} is null)`.mapWith(Number),
        primaryIssue: sql<string>`mode() within group (order by ${incident.type})`,
      })
      .from(incident)
      .innerJoin(housingUnit, eq(housingUnit.id, incident.housingUnitId))
      .where(lately)
      .groupBy(housingUnit.id)
      .having(gte(count(), PROBLEM_DETECTION.minIncidentsToFlag))
      .orderBy(desc(weight), asc(housingUnit.code))
      .limit(DISPLAY_LIMITS.problemUnits),
    db
      .select({ date: max(incident.date) })
      .from(incident)
      .innerJoin(housingUnit, eq(housingUnit.id, incident.housingUnitId))
      .where(lately),
  ])
  return {
    problemUnits,
    conflictFreeDays: latest?.date
      ? daysSinceCeil(latest.date, now)
      : PROBLEM_DETECTION.recentIncidentsDays,
  }
}

/**
 * Follow-ups whose agreed day has passed while the incident is still open: the
 * day somebody chose, or the day an agreement was to be looked at again. Only
 * those that slipped; what is due tomorrow is on /incidents.
 */
export async function followUpQueue(viewer: WorldViewer, now: Date, page: QueuePage) {
  const columns = {
    total: totalRows,
    id: incident.id,
    code: resident.code,
    displayName: resident.displayName,
    unitCode: housingUnit.code,
  }
  const [dated, agreed] = await Promise.all([
    db
      .select({ ...columns, day: incident.nextFollowUpDate })
      .from(incident)
      .innerJoin(housingUnit, eq(housingUnit.id, incident.housingUnitId))
      .leftJoin(resident, eq(resident.id, incident.subjectId))
      .where(
        and(
          isNull(incident.resolvedAt),
          lt(incident.nextFollowUpDate, now),
          unitWorldFilter(viewer),
        ),
      )
      .orderBy(asc(incident.nextFollowUpDate))
      .limit(page.limit),
    // An agreement carries its own day to look back. Without this one, that
    // day passed in silence whenever the incident had no follow-up date.
    db
      .select({ ...columns, day: conflictAgreement.reviewDate })
      .from(conflictAgreement)
      .innerJoin(incident, eq(incident.id, conflictAgreement.incidentId))
      .innerJoin(housingUnit, eq(housingUnit.id, incident.housingUnitId))
      .leftJoin(resident, eq(resident.id, incident.subjectId))
      .where(
        and(
          isNull(conflictAgreement.reviewedAt),
          lt(conflictAgreement.reviewDate, now),
          isNull(incident.resolvedAt),
          isNull(incident.nextFollowUpDate),
          unitWorldFilter(viewer),
        ),
      )
      .orderBy(asc(conflictAgreement.reviewDate))
      .limit(page.limit),
  ])
  const rows = [...dated, ...agreed].map(({ id, code, displayName, unitCode, day }) => ({
    id,
    subject: code === null ? null : residentName({ code, displayName }),
    unitCode,
    daysOverdue: day ? daysSinceCeil(day, now) : 0,
  }))
  return {
    rows: rows.slice(0, page.limit),
    total: (dated[0]?.total ?? 0) + (agreed[0]?.total ?? 0),
  }
}

/** Wishes to move that nobody has answered. */
export async function transferQueue(viewer: WorldViewer, now: Date, page: QueuePage) {
  const rows = await db
    .select({
      total: totalRows,
      id: transferRequest.id,
      residentCode: resident.code,
      residentDisplayName: resident.displayName,
      unitCode: housingUnit.code,
      createdAt: transferRequest.createdAt,
    })
    .from(transferRequest)
    .innerJoin(resident, eq(resident.id, transferRequest.residentId))
    .leftJoin(placement, eq(placement.id, transferRequest.currentPlacementId))
    .leftJoin(housingUnit, eq(housingUnit.id, placement.housingUnitId))
    .where(and(eq(transferRequest.status, 'PENDING'), residentWorldFilter(viewer)))
    .orderBy(...firstAbout(page, resident.id), asc(transferRequest.createdAt))
    .limit(page.limit)
  return queueOf(rows, ({ createdAt, ...row }) => ({
    ...row,
    daysSinceCreated: daysSinceCeil(createdAt, now),
  }))
}

/**
 * Open repairs. Which make the page is decided by patience, as in the list of
 * steps: something urgent since yesterday before something small since spring.
 */
export async function repairQueue(viewer: WorldViewer, now: Date, page: QueuePage) {
  const patience = sql.join(
    [
      sql`case ${maintenanceRequest.priority}`,
      ...Object.entries(REPAIR_PATIENCE).map(
        ([priority, days]) => sql`when ${priority} then ${sql.raw(String(days))}`,
      ),
      sql`else ${sql.raw(String(REPAIR_PATIENCE.NORMAL))} end`,
    ],
    sql` `,
  )
  const rows = await db
    .select({
      total: totalRows,
      id: maintenanceRequest.id,
      title: maintenanceRequest.title,
      priority: maintenanceRequest.priority,
      createdAt: maintenanceRequest.createdAt,
      unitCode: housingUnit.code,
    })
    .from(maintenanceRequest)
    .innerJoin(housingUnit, eq(housingUnit.id, maintenanceRequest.housingUnitId))
    .where(
      and(
        inArray(maintenanceRequest.status, ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD']),
        unitWorldFilter(viewer),
      ),
    )
    .orderBy(
      desc(
        sql`extract(epoch from (${now.toISOString()}::timestamp - ${maintenanceRequest.createdAt})) / (${patience})`,
      ),
    )
    .limit(page.limit)
  // On the page itself the longest wait leads.
  const oldestFirst = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  return queueOf(oldestFirst, ({ createdAt, ...row }) => ({
    ...row,
    daysOpen: daysSinceCeil(createdAt, now),
  }))
}
