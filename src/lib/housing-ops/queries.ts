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

import { and, asc, desc, eq, gte, inArray, ne, notInArray } from 'drizzle-orm'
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
  PERIODIC_INSPECTION_KINDS,
  type InspectionKindId,
  type InspectionStatusId,
} from '@/lib/config/inspections'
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
import { periodicDueList, storedQuestions, upcomingVisits } from './inspections'
import { checklistFor, hasMoveInChecklist, progressOf } from './move-in'
import {
  isUnfinishedMove,
  latestPlacement,
  MOVING_RESIDENT_STATUSES,
  type PlacementFact,
} from './unfinished-moves'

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
  limit = 200,
): Promise<InspectionListRow[]> {
  const rows = await db.query.inspection.findMany({
    where: and(
      inArray(inspection.status, [...statuses]),
      unitIdInWorld(viewer, inspection.housingUnitId),
    ),
    with: LIST_WITH,
    orderBy: [asc(inspection.scheduledFor), desc(inspection.createdAt)],
    limit,
  })
  return rows.map(toListRow)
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

/** Periodic inspections due soon or overdue, with the unit to show. */
export async function listPeriodicDue(viewer: WorldViewer, now: Date) {
  const [units, periodic] = await Promise.all([
    db.query.housingUnit.findMany({
      where: and(ne(housingUnit.status, 'CLOSED'), unitWorldFilter(viewer)),
      columns: UNIT_COLUMNS,
      orderBy: [asc(housingUnit.code)],
    }),
    db
      .select({
        housingUnitId: inspection.housingUnitId,
        kind: inspection.kind,
        status: inspection.status,
        completedAt: inspection.completedAt,
      })
      .from(inspection)
      .where(inArray(inspection.kind, [...PERIODIC_INSPECTION_KINDS])),
  ])
  const byId = new Map(units.map((unit) => [unit.id, unit]))
  return periodicDueList({ unitIds: units.map((u) => u.id), inspections: periodic, now }).map(
    (due) => ({ ...due, unit: byId.get(due.housingUnitId)! }),
  )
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
export async function listMoveIns(viewer: WorldViewer, now: Date) {
  const since = new Date(now.getTime() - MOVE_IN_WINDOW_DAYS * 86_400_000)
  const placements = await db.query.placement.findMany({
    where: and(
      eq(placement.status, 'ACTIVE'),
      gte(placement.startDate, since),
      residentIdInWorld(viewer, placement.residentId),
    ),
    columns: { id: true, startDate: true, status: true },
    with: {
      resident: { columns: RESIDENT_NAME_SELECT },
      housingUnit: { columns: UNIT_COLUMNS },
    },
    orderBy: [desc(placement.startDate)],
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
  return placements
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
 * never moved in (`isUnfinishedMove`). The SQL narrows to people without an
 * ACTIVE placement who have a closed one; the rule itself is the pure function,
 * so the list and the /transfer-requests/complete gate cannot disagree.
 */
export async function listUnfinishedMoves(viewer: WorldViewer): Promise<UnfinishedMoveRow[]> {
  const people = await db.query.resident.findMany({
    where: and(
      inArray(resident.status, [...MOVING_RESIDENT_STATUSES]),
      residentWorldFilter(viewer),
      notInArray(
        resident.id,
        db
          .select({ residentId: placement.residentId })
          .from(placement)
          .where(eq(placement.status, 'ACTIVE')),
      ),
      inArray(
        resident.id,
        db
          .select({ residentId: placement.residentId })
          .from(placement)
          .where(inArray(placement.status, ['TRANSFERRED', 'ENDED'])),
      ),
    ),
    columns: { ...RESIDENT_NAME_SELECT, status: true },
    with: {
      placements: {
        columns: {
          status: true,
          endReason: true,
          startDate: true,
          endDate: true,
          housingUnitId: true,
        },
        with: { housingUnit: { columns: { id: true, code: true } } },
      },
    },
  })
  return people
    .map((person) => {
      const placements = person.placements as unknown as (PlacementFact & {
        housingUnit: { id: string; code: string } | null
      })[]
      if (!isUnfinishedMove(person.status, placements)) return null
      const last = latestPlacement(placements)
      return {
        residentId: person.id,
        name: residentName(person),
        fromUnit: last?.housingUnit ?? null,
        since: last?.endDate ?? null,
      }
    })
    .filter((row): row is UnfinishedMoveRow => row !== null)
    .sort((a, b) => (a.since?.getTime() ?? 0) - (b.since?.getTime() ?? 0))
}
