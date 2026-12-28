/**
 * Reads for housing operations. Callers check permission first; the shapes
 * here are already the minimum each screen needs — the inspector's reads carry
 * a unit's code and address and a room's label, and never a person.
 *
 * Every staff read takes the viewer and keeps to their world (real staff see
 * real units only, a /demo persona simulated ones only). The two portal reads
 * (`upcomingVisitsForUnit`, `moveInForResident`) are keyed by the signed-in
 * client's own flat/resident and need no filter.
 */

import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  max,
  ne,
  notInArray,
  or,
  sql,
} from 'drizzle-orm'
import {
  db,
  housingUnit,
  inspection,
  moveInChecklistItem,
  placement,
  resident,
  user as userTable,
} from '@/lib/db'
import {
  INSPECTION_STATUSES,
  PERIODIC_DUE_SOON_DAYS,
  PERIODIC_INSPECTION_KINDS,
  PERIODIC_INTERVAL_MONTHS,
  type InspectionKindId,
  type InspectionStatusId,
} from '@/lib/config/inspections'
import { firstAbout, queueOf, totalRows, type Queue, type QueuePage } from '@/lib/inbox/queue'
import { MOVE_IN_WINDOW_DAYS } from '@/lib/config/move-in'
import {
  residentIdInWorld,
  residentWorldFilter,
  unitIdInWorld,
  unitWorldFilter,
  userWorldFilter,
  type WorldViewer,
} from '@/lib/simulation/world'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { isOpenInspection, periodicDueList, storedQuestions, upcomingVisits } from './inspections'
import { checklistFor, hasMoveInChecklist, progressOf } from './move-in'
import { MOVE_END_REASONS, MOVING_RESIDENT_STATUSES } from './unfinished-moves'

const UNIT_COLUMNS = { id: true, code: true, address: true } as const

export interface InspectionListRow {
  id: string
  kind: InspectionKindId
  status: InspectionStatusId
  scheduledFor: Date | null
  scheduledUntil: Date | null
  createdAt: Date
  completedAt: Date | null
  unit: { id: string; code: string; address: string }
  spotLabel: string | null
  inspectorName: string | null
}

function toListRow(row: {
  id: string
  kind: InspectionKindId
  status: InspectionStatusId
  scheduledFor: Date | null
  scheduledUntil: Date | null
  createdAt: Date
  completedAt: Date | null
  housingUnit: unknown
  spot: unknown
  inspector: unknown
}): InspectionListRow {
  const unit = row.housingUnit as { id: string; code: string; address: string }
  const spot = row.spot as { code: string; label: string | null } | null
  const inspector = row.inspector as { name: string } | null
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    scheduledFor: row.scheduledFor,
    scheduledUntil: row.scheduledUntil,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
    unit,
    spotLabel: spot ? (spot.label ?? spot.code) : null,
    inspectorName: inspector?.name ?? null,
  }
}

const LIST_WITH = {
  housingUnit: { columns: UNIT_COLUMNS },
  spot: { columns: { code: true, label: true } },
  inspector: { columns: { name: true } },
} as const

/** The housing manager's queue: open first, then the recent done ones. */
export async function listInspectionQueue(
  viewer: WorldViewer,
  statuses: readonly InspectionStatusId[],
  page: QueuePage,
): Promise<Queue<InspectionListRow>> {
  const where = and(
    inArray(inspection.status, [...statuses]),
    unitIdInWorld(viewer, inspection.housingUnitId),
  )
  const [rows, total] = await Promise.all([
    db.query.inspection.findMany({
      where,
      with: LIST_WITH,
      orderBy: [asc(inspection.scheduledFor), desc(inspection.createdAt)],
      limit: page.limit,
    }),
    db.$count(inspection, where),
  ])
  return { rows: rows.map(toListRow), total }
}

/** An inspector's own visits — booked and done, nothing else. */
export async function listAssignedInspections(
  viewer: WorldViewer,
  inspectorId: string,
): Promise<InspectionListRow[]> {
  const rows = await db.query.inspection.findMany({
    where: and(
      eq(inspection.inspectorId, inspectorId),
      unitIdInWorld(viewer, inspection.housingUnitId),
      inArray(inspection.status, ['SCHEDULED', 'DONE']),
    ),
    with: LIST_WITH,
    orderBy: [desc(inspection.scheduledFor)],
    limit: 100,
  })
  return rows.map(toListRow)
}

/** One inspection, or null when it is unknown or belongs to the other world. */
export async function getInspectionDetail(viewer: WorldViewer, id: string) {
  const row = await db.query.inspection.findFirst({
    where: and(eq(inspection.id, id), unitIdInWorld(viewer, inspection.housingUnitId)),
    with: {
      ...LIST_WITH,
      findings: {
        with: { maintenanceRequest: { columns: { id: true, status: true, title: true } } },
      },
    },
  })
  if (!row) return null
  return {
    ...toListRow(row),
    inspectorId: row.inspectorId,
    templateId: row.templateId,
    questions: storedQuestions(row.questions),
    answers: (row.answers ?? null) as Record<string, unknown> | null,
    summary: row.summary,
    residentsNotifiedAt: row.residentsNotifiedAt,
    cancelReason: row.cancelReason,
    spotId: row.spotId,
    findings: (
      row.findings as unknown as {
        id: string
        description: string
        location: string | null
        needsRepair: boolean
        category: string | null
        maintenanceRequest: { id: string; status: string; title: string } | null
      }[]
    ).map((finding) => ({ ...finding })),
  }
}

/** How many people live in a unit now. A COUNT — scheduling needs no names. */
export async function residentsLivingIn(housingUnitId: string): Promise<number> {
  const rows = await db
    .select({ id: placement.id })
    .from(placement)
    .where(and(eq(placement.housingUnitId, housingUnitId), eq(placement.status, 'ACTIVE')))
  return rows.length
}

/**
 * Periodic inspections due soon or overdue, never inspected first. The
 * database finds the homes, `periodicDueList` says what is due when.
 */
export async function listPeriodicDue(viewer: WorldViewer, now: Date, page: QueuePage) {
  const horizon = new Date(now.getTime() + PERIODIC_DUE_SOON_DAYS * 86_400_000)
  const lists = await Promise.all(
    PERIODIC_INSPECTION_KINDS.map(async (kind) => {
      const months = sql.raw(String(PERIODIC_INTERVAL_MONTHS[kind]))
      const lastDone = max(inspection.completedAt)
      const rows = await db
        .select({
          total: totalRows,
          id: housingUnit.id,
          code: housingUnit.code,
          address: housingUnit.address,
          lastDone,
        })
        .from(housingUnit)
        .leftJoin(
          inspection,
          and(
            eq(inspection.housingUnitId, housingUnit.id),
            eq(inspection.kind, kind),
            eq(inspection.status, 'DONE'),
          ),
        )
        .where(
          and(
            ne(housingUnit.status, 'CLOSED'),
            unitWorldFilter(viewer),
            notInArray(
              housingUnit.id,
              db
                .select({ id: inspection.housingUnitId })
                .from(inspection)
                .where(
                  and(
                    eq(inspection.kind, kind),
                    inArray(inspection.status, INSPECTION_STATUSES.filter(isOpenInspection)),
                  ),
                ),
            ),
          ),
        )
        .groupBy(housingUnit.id)
        .having(
          or(
            isNull(lastDone),
            lte(
              sql`${lastDone} + ${sql.raw("interval '1 month'")} * ${months}`,
              horizon.toISOString(),
            ),
          ),
        )
        .orderBy(sql`${lastDone} asc nulls first`, asc(housingUnit.code))
        .limit(page.limit)
      const homes = new Map(rows.map(({ id, code, address }) => [id, { id, code, address }]))
      const due = periodicDueList({
        kinds: [kind],
        unitIds: rows.map((row) => row.id),
        inspections: rows.map((row) => ({
          housingUnitId: row.id,
          kind,
          status: 'DONE' as const,
          completedAt: row.lastDone,
        })),
        now,
      })
      return {
        rows: due.map((row) => ({ ...row, unit: homes.get(row.housingUnitId)! })),
        total: rows[0]?.total ?? 0,
      }
    }),
  )
  return {
    rows: lists
      .flatMap((list) => list.rows)
      .sort((a, b) => (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0))
      .slice(0, page.limit),
    total: lists.reduce((sum, list) => sum + list.total, 0),
  }
}

/** The visits a resident's household is told about, read from the bookings. */
export async function upcomingVisitsForUnit(housingUnitId: string, now: Date) {
  const rows = await db.query.inspection.findMany({
    where: and(eq(inspection.housingUnitId, housingUnitId), eq(inspection.status, 'SCHEDULED')),
    columns: { id: true, kind: true, status: true, scheduledFor: true, scheduledUntil: true },
    with: { inspector: { columns: { name: true } } },
    orderBy: [asc(inspection.scheduledFor)],
  })
  return upcomingVisits(rows, now).map((row) => ({
    id: row.id,
    kind: row.kind,
    from: row.scheduledFor!,
    until: row.scheduledUntil!,
    inspectorName: (row.inspector as { name: string } | null)?.name ?? null,
  }))
}

/** Placements new enough to carry a move-in checklist, with their progress. */
export async function listMoveIns(viewer: WorldViewer, now: Date, page: QueuePage) {
  const since = new Date(now.getTime() - MOVE_IN_WINDOW_DAYS * 86_400_000)
  const where = and(
    eq(placement.status, 'ACTIVE'),
    gte(placement.startDate, since),
    residentIdInWorld(viewer, placement.residentId),
  )
  const total = await db.$count(placement, where)
  const placements = await db.query.placement.findMany({
    where,
    columns: { id: true, startDate: true, status: true },
    with: {
      resident: { columns: RESIDENT_NAME_SELECT },
      housingUnit: { columns: UNIT_COLUMNS },
    },
    orderBy: [desc(placement.startDate)],
    limit: page.limit,
  })
  const ticks =
    placements.length === 0
      ? []
      : await db
          .select({
            placementId: moveInChecklistItem.placementId,
            item: moveInChecklistItem.item,
            doneAt: moveInChecklistItem.doneAt,
          })
          .from(moveInChecklistItem)
          .where(
            inArray(
              moveInChecklistItem.placementId,
              placements.map((p) => p.id),
            ),
          )
  const rows = placements
    .filter((p) => hasMoveInChecklist(p, now))
    .map((p) => {
      const entries = checklistFor(p.id, ticks)
      const person = p.resident as unknown as { id: string; code: string; displayName: string }
      return {
        placementId: p.id,
        startDate: p.startDate,
        residentId: person.id,
        residentName: residentName(person),
        unit: p.housingUnit as unknown as { id: string; code: string; address: string },
        entries,
        progress: progressOf(entries),
      }
    })
  return { rows, total }
}

/** One resident's own move-in checklist, if their placement is new enough. */
export async function moveInForResident(residentId: string, now: Date) {
  const current = await db.query.placement.findFirst({
    where: and(eq(placement.residentId, residentId), eq(placement.status, 'ACTIVE')),
    columns: { id: true, startDate: true, status: true, housingUnitId: true },
  })
  if (!current || !hasMoveInChecklist(current, now)) return null
  const ticks = await db
    .select({
      placementId: moveInChecklistItem.placementId,
      item: moveInChecklistItem.item,
      doneAt: moveInChecklistItem.doneAt,
    })
    .from(moveInChecklistItem)
    .where(eq(moveInChecklistItem.placementId, current.id))
  return { placementId: current.id, entries: checklistFor(current.id, ticks) }
}

/** Active inspectors by id → name; used to validate a scheduling pick. */
export async function findActiveInspector(viewer: WorldViewer, id: string) {
  return db.query.user.findFirst({
    where: and(
      eq(userTable.id, id),
      eq(userTable.role, 'INSPEKTION'),
      eq(userTable.active, true),
      userWorldFilter(viewer),
    ),
    columns: { id: true, name: true },
  })
}

/** Residents currently placed in a unit — for the "move together" picker. */
export async function flatmatesOf(viewer: WorldViewer, housingUnitId: string) {
  const rows = await db.query.placement.findMany({
    where: and(
      eq(placement.housingUnitId, housingUnitId),
      eq(placement.status, 'ACTIVE'),
      residentIdInWorld(viewer, placement.residentId),
    ),
    columns: { id: true },
    with: { resident: { columns: RESIDENT_NAME_SELECT } },
  })
  return rows.map((row) => {
    const person = row.resident as unknown as { id: string; code: string; displayName: string }
    return { placementId: row.id, residentId: person.id, name: residentName(person) }
  })
}

export interface UnfinishedMoveRow {
  residentId: string
  name: string
  /** The flat they moved out of. */
  fromUnit: { id: string; code: string } | null
  /** When that placement ended. */
  since: Date | null
}

/**
 * «Umzug nicht abgeschlossen» — people of the viewer's world who moved out and
 * never moved in: `isUnfinishedMove` as SQL, longest first. The database test
 * holds the two against each other.
 */
export async function listUnfinishedMoves(
  viewer: WorldViewer,
  page: QueuePage,
): Promise<Queue<UnfinishedMoveRow>> {
  // The placement that happened last, as `latestPlacement` picks it.
  const last = db
    .select({
      status: placement.status,
      endReason: placement.endReason,
      endDate: placement.endDate,
      housingUnitId: placement.housingUnitId,
    })
    .from(placement)
    .where(eq(placement.residentId, resident.id))
    .orderBy(desc(placement.startDate), sql`${placement.endDate} desc nulls first`)
    .limit(1)
    .as('last_placement')
  const rows = await db
    .select({
      total: totalRows,
      id: resident.id,
      code: resident.code,
      displayName: resident.displayName,
      unitId: housingUnit.id,
      unitCode: housingUnit.code,
      since: last.endDate,
    })
    .from(resident)
    .innerJoinLateral(last, sql`true`)
    .innerJoin(housingUnit, eq(housingUnit.id, last.housingUnitId))
    .where(
      and(
        inArray(resident.status, [...MOVING_RESIDENT_STATUSES]),
        residentWorldFilter(viewer),
        notInArray(
          resident.id,
          db
            .select({ residentId: placement.residentId })
            .from(placement)
            .where(eq(placement.status, 'ACTIVE')),
        ),
        or(
          eq(last.status, 'TRANSFERRED'),
          and(eq(last.status, 'ENDED'), inArray(last.endReason, [...MOVE_END_REASONS])),
        ),
      ),
    )
    .orderBy(...firstAbout(page, resident.id), sql`${last.endDate} asc nulls first`)
    .limit(page.limit)
  return queueOf(rows, (row) => ({
    residentId: row.id,
    name: residentName(row),
    fromUnit: { id: row.unitId, code: row.unitCode },
    since: row.since,
  }))
}
