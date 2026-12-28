/**
 * Loading the caseload a role's KPIs are computed over.
 *
 * Kept apart from `role-kpis.ts` on purpose: the arithmetic there is pure and
 * unit-tested, this is I/O. The same split `lib/jobcoach/queue.ts` already uses,
 * and the reason the KPI rules can be proven without a database.
 *
 * ## Whose caseload
 *
 * A specialist is measured on the people THEY hold — that is the point of a
 * per-role KPI, and a product-wide number would recreate the aggregate that
 * told the Jobcoach "23 laufend" while their own board showed nothing.
 *
 * A viewer with reach over every domain has no single seat, so they see the
 * whole real population instead: for them these are pilot numbers, not a
 * personal scorecard.
 *
 * Unclaimed placeholder profiles never count, in either case, and neither does
 * the other world: real staff count real clients, a /demo persona simulated
 * ones. @see ./real-data.ts
 */

import { and, eq, inArray } from 'drizzle-orm'
import {
  careAssignment,
  db,
  eventRsvp,
  learningRecord,
  opportunityApplication,
  resident,
} from '@/lib/db'
import { residentWorldFilter, type WorldViewer } from '@/lib/simulation/world'
import { isAwaitingAnswer } from '@/lib/jobcoach/queue'
import {
  computeJobKpis,
  computeVolunteeringKpis,
  type JobKpiClient,
  type KpiValue,
  type VolunteeringKpiClient,
} from './role-kpis'
import type { CareRoleId } from '@/lib/config/care'
import { residentName } from '@/lib/utils/resident-name'

export interface RoleKpiRequest {
  domain: CareRoleId
  /** null = every resident of the viewer's world (a viewer whose reach is all domains). */
  staffId: string | null
  /** Whose world to count. */
  viewer: WorldViewer | null | undefined
}

/**
 * The residents a KPI set covers: this world's, no placeholders, and for a
 * specialist the people they hold. As a condition, so "who counts" is said in
 * one place and no list of ids travels to the database and back.
 */
function covered({ staffId, domain, viewer }: RoleKpiRequest) {
  return and(
    residentWorldFilter(viewer),
    eq(resident.isPlaceholder, false),
    staffId === null
      ? undefined
      : inArray(
          resident.id,
          db
            .select({ id: careAssignment.residentId })
            .from(careAssignment)
            .where(and(eq(careAssignment.staffId, staffId), eq(careAssignment.role, domain))),
        ),
  )
}

const APPLICATION = {
  residentId: opportunityApplication.residentId,
  opportunityId: opportunityApplication.opportunityId,
  stage: opportunityApplication.stage,
  createdAt: opportunityApplication.createdAt,
  createdBy: opportunityApplication.createdBy,
  supportedByUserId: opportunityApplication.supportedByUserId,
}

/** Rows by the person they are about. */
function byResident<T extends { residentId: string }>(rows: readonly T[]) {
  const people = new Map<string, T[]>()
  for (const row of rows) {
    const mine = people.get(row.residentId)
    if (mine) mine.push(row)
    else people.set(row.residentId, [row])
  }
  return (id: string) => people.get(id) ?? []
}

export async function loadJobKpis(request: RoleKpiRequest): Promise<KpiValue[]> {
  const [people, records, applications] = await Promise.all([
    db
      .select({
        id: resident.id,
        code: resident.code,
        displayName: resident.displayName,
        createdAt: resident.createdAt,
      })
      .from(resident)
      .where(covered(request)),
    db
      .select({
        residentId: learningRecord.residentId,
        kind: learningRecord.kind,
        status: learningRecord.status,
        updatedAt: learningRecord.updatedAt,
        languageCode: learningRecord.languageCode,
      })
      .from(learningRecord)
      .innerJoin(resident, eq(resident.id, learningRecord.residentId))
      .where(covered(request)),
    db
      .select(APPLICATION)
      .from(opportunityApplication)
      .innerJoin(resident, eq(resident.id, opportunityApplication.residentId))
      .where(covered(request)),
  ])
  const recordsOf = byResident(records)
  const applicationsOf = byResident(applications)
  const rows = people.map((person) => ({
    ...person,
    learningRecords: recordsOf(person.id),
    opportunityApplications: applicationsOf(person.id),
  }))

  const clients: JobKpiClient[] = rows.map((row) => {
    // Threads nobody has answered are not contact, so they are not a first
    // contact either. Left in, the median would have measured how quickly
    // RESIDENTS click — a client who pressed "Ich habe Interesse" on day one
    // and waited two months would have reported one day, and the tile would
    // have improved fastest exactly where the service was slowest.
    // @see lib/jobcoach/queue.ts
    const answered = row.opportunityApplications.filter((a) => !isAwaitingAnswer(a))

    return {
      residentId: row.id,
      name: residentName(row),
      createdAt: row.createdAt,
      learningRecords: row.learningRecords,
      applications: row.opportunityApplications,
      // The earliest answered application is the best available proxy for
      // "first contact": it is the first moment this product can witness. An
      // approach made by phone and never recorded is invisible here, which is a
      // limit of the data rather than of the metric — and a reason the number
      // belongs beside a caseload size rather than alone.
      //
      // For a thread the resident opened and staff later took up, this is still
      // the date of the CLICK rather than of the reply, so the figure remains a
      // lower bound on the delay. Recording an answeredAt would tighten it; a
      // lower bound that cannot be gamed by the resident's own action is the
      // improvement that mattered.
      firstContactAt: answered.length
        ? answered.reduce(
            (earliest, a) => (a.createdAt < earliest ? a.createdAt : earliest),
            answered[0].createdAt,
          )
        : null,
    }
  })

  return computeJobKpis(clients)
}

export async function loadVolunteeringKpis(request: RoleKpiRequest): Promise<KpiValue[]> {
  const [people, applications, rsvps] = await Promise.all([
    db.select({ id: resident.id }).from(resident).where(covered(request)),
    db
      .select(APPLICATION)
      .from(opportunityApplication)
      .innerJoin(resident, eq(resident.id, opportunityApplication.residentId))
      .where(covered(request)),
    db
      .selectDistinct({ residentId: eventRsvp.residentId, status: eventRsvp.status })
      .from(eventRsvp)
      .innerJoin(resident, eq(resident.id, eventRsvp.residentId))
      .where(covered(request)),
  ])
  const applicationsOf = byResident(applications)
  const rsvpsOf = byResident(rsvps)
  const clients: VolunteeringKpiClient[] = people.map(({ id }) => ({
    residentId: id,
    applications: applicationsOf(id),
    rsvpStatuses: rsvpsOf(id).map((row) => row.status),
  }))
  return computeVolunteeringKpis(clients)
}
