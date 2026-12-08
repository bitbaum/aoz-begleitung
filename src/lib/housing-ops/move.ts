/**
 * Moving a person and what a vacated room sets in motion — the database side.
 *
 * `moveResidentTx` is the body `transferPlacement` always ran, lifted out so
 * the transfer-request flow (one person or a household together) runs the
 * SAME move inside its own transaction instead of a second copy of it. Every
 * ended or transferred placement opens its room's move-out inspection here,
 * so no path that frees a room can forget it.
 */

import { and, eq, inArray, isNull, ne } from 'drizzle-orm'
import {
  db,
  housingUnit,
  inspection,
  placement as placementTable,
  placementSpot,
  resident as residentTable,
  type Resident,
} from '@/lib/db'
import { calculateCompatibility, saveBidirectionalAssessment } from '@/lib/compatibility'
import { toResidentProfile } from '@/lib/compatibility/convert'
import { calculateAverageScores } from '@/lib/compatibility/placement-scores'
import type { InspectionStatusId } from '@/lib/config/inspections'
import { isOpenInspection, moveOutInspectionValues } from './inspections'
import { endedAsMove, isUnfinishedMove, latestPlacement } from './unfinished-moves'

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export type EndReasonId = 'NATURAL' | 'CONFLICT' | 'REQUEST' | 'CAPACITY' | 'UPGRADE' | 'OTHER'

/** The room a move-out inspection is about: a spot, or the whole unit. */
export interface VacatedRoom {
  housingUnitId: string
  spotId: string | null
}

/**
 * Is one of these move-out inspections still open for this exact room? One
 * open move-out per room is enough: the room is inspected before anybody else
 * moves in, whichever placement freed it. Pure, so the rule is a unit test.
 */
export function hasOpenMoveOutFor(
  open: readonly { kind: string; status: string; housingUnitId: string; spotId: string | null }[],
  room: VacatedRoom,
): boolean {
  return open.some(
    (row) =>
      row.kind === 'MOVE_OUT' &&
      isOpenInspection(row.status as InspectionStatusId) &&
      row.housingUnitId === room.housingUnitId &&
      (row.spotId ?? null) === (room.spotId ?? null),
  )
}

/**
 * Open the move-out inspection for a placement that just ended — unless the
 * room already has an open one. Idempotent twice over: the open-one check
 * here, and the unique (sourcePlacementId, kind) index that turns a retry into
 * a no-op. Returns the new inspection's id, or null if none was needed.
 */
export async function openMoveOutInspectionTx(
  tx: Tx,
  ended: { id: string; housingUnitId: string; spotId: string | null },
  actorId: string | null,
): Promise<string | null> {
  const open = await tx
    .select({
      kind: inspection.kind,
      status: inspection.status,
      housingUnitId: inspection.housingUnitId,
      spotId: inspection.spotId,
    })
    .from(inspection)
    .where(
      and(
        eq(inspection.kind, 'MOVE_OUT'),
        eq(inspection.housingUnitId, ended.housingUnitId),
        ended.spotId ? eq(inspection.spotId, ended.spotId) : isNull(inspection.spotId),
        inArray(inspection.status, ['TO_SCHEDULE', 'SCHEDULED']),
      ),
    )
  if (hasOpenMoveOutFor(open, ended)) return null

  const [row] = await tx
    .insert(inspection)
    .values(moveOutInspectionValues(ended, actorId))
    .onConflictDoNothing()
    .returning({ id: inspection.id })
  return row?.id ?? null
}

/** Throw unless the spot is free and belongs to the unit. */
export async function assertTargetSpotFreeTx(
  tx: Tx,
  targetHousingUnitId: string,
  targetSpotId: string,
): Promise<void> {
  const targetSpot = await tx.query.placementSpot.findFirst({
    where: eq(placementSpot.id, targetSpotId),
  })
  if (
    !targetSpot ||
    targetSpot.status !== 'AVAILABLE' ||
    targetSpot.housingUnitId !== targetHousingUnitId
  ) {
    throw new Error('Target spot is not available')
  }
}

/**
 * Open a new ACTIVE placement at a spot already checked free: compatibility
 * with the people living there, the placement row, and the spot taken.
 */
export async function startPlacementTx(
  tx: Tx,
  input: {
    residentId: string
    targetHousingUnitId: string
    targetSpotId: string
    placementNotes: string
  },
): Promise<string> {
  const { residentId, targetHousingUnitId, targetSpotId } = input
  const resident = await tx.query.resident.findFirst({
    where: eq(residentTable.id, residentId),
  })
  if (!resident) throw new Error('Resident not found')

  const targetResidents = await tx.query.placement.findMany({
    where: and(
      eq(placementTable.housingUnitId, targetHousingUnitId),
      eq(placementTable.status, 'ACTIVE'),
    ),
    with: { resident: true },
  })

  const { compatibilityScore, lifestyleScore, socialScore, practicalScore, riskScore } =
    calculateAverageScores(resident, targetResidents)

  if (targetResidents.length > 0) {
    const residentProfile = toResidentProfile(resident)
    for (const existingPlacement of targetResidents) {
      // (`db.query`'s relation typing collapses to an untyped fallback for
      // this schema; at runtime `.resident` is one Resident row.)
      const otherProfile = toResidentProfile(existingPlacement.resident as unknown as Resident)
      const score = calculateCompatibility(residentProfile, otherProfile)
      await saveBidirectionalAssessment(tx, residentId, existingPlacement.residentId, score)
    }
  }

  const [created] = await tx
    .insert(placementTable)
    .values({
      residentId,
      housingUnitId: targetHousingUnitId,
      spotId: targetSpotId,
      startDate: new Date(),
      status: 'ACTIVE',
      compatibilityScore,
      lifestyleScore,
      socialScore,
      practicalScore,
      riskScore,
      placementNotes: input.placementNotes,
    })
    .returning({ id: placementTable.id })

  await tx
    .update(placementSpot)
    .set({ status: 'OCCUPIED' })
    .where(eq(placementSpot.id, targetSpotId))

  return created.id
}

/** A unit with no free spot left is FULL. */
export async function markUnitFullIfNoSpotTx(tx: Tx, housingUnitId: string): Promise<void> {
  const unit = await tx.query.housingUnit.findFirst({
    where: eq(housingUnit.id, housingUnitId),
    with: {
      spots: {
        where: and(eq(placementSpot.status, 'AVAILABLE'), ne(placementSpot.type, 'ROOM')),
      },
    },
  })
  if (unit && unit.spots.length === 0) {
    await tx.update(housingUnit).set({ status: 'FULL' }).where(eq(housingUnit.id, housingUnitId))
  }
}

export interface MoveInput {
  currentPlacementId: string
  residentId: string
  targetHousingUnitId: string
  targetSpotId: string
  transferReason: EndReasonId
  notes?: string | null
}

export interface MoveResult {
  fromHousingUnitId: string
  newPlacementId: string
  moveOutInspectionId: string | null
}

/** End the current placement as TRANSFERRED and start one at the target spot. */
export async function moveResidentTx(
  tx: Tx,
  input: MoveInput,
  actorId: string | null,
): Promise<MoveResult> {
  const { currentPlacementId, residentId, targetHousingUnitId, targetSpotId, transferReason } =
    input
  const notes = input.notes || undefined

  // 1. Current placement
  const currentPlacement = await tx.query.placement.findFirst({
    where: eq(placementTable.id, currentPlacementId),
    with: { spot: true },
  })
  if (!currentPlacement) throw new Error('Current placement not found')
  if (currentPlacement.status !== 'ACTIVE') {
    throw new Error('Only active placements can be transferred')
  }
  if (currentPlacement.residentId !== residentId) {
    throw new Error('Current placement not found')
  }

  // 2. Target spot must be free
  await assertTargetSpotFreeTx(tx, targetHousingUnitId, targetSpotId)

  // 3. End the current placement with TRANSFERRED status
  await tx
    .update(placementTable)
    .set({
      status: 'TRANSFERRED',
      endDate: new Date(),
      endReason: transferReason,
      outcomeNotes: notes,
    })
    .where(eq(placementTable.id, currentPlacementId))

  // 4. Free the old spot
  if (currentPlacement.spotId) {
    await tx
      .update(placementSpot)
      .set({ status: 'AVAILABLE' })
      .where(eq(placementSpot.id, currentPlacement.spotId))
  }

  // 5. The vacated room is inspected before anyone else gets it.
  const moveOutInspectionId = await openMoveOutInspectionTx(
    tx,
    {
      id: currentPlacement.id,
      housingUnitId: currentPlacement.housingUnitId,
      spotId: currentPlacement.spotId,
    },
    actorId,
  )

  // 6.–8. The new placement at the target (compatibility, spot taken)
  const newPlacementId = await startPlacementTx(tx, {
    residentId,
    targetHousingUnitId,
    targetSpotId,
    placementNotes: `Verlegt von ${currentPlacement.housingUnitId}. ${notes || ''}`.trim(),
  })

  // 9. Unit statuses
  const oldUnit = await tx.query.housingUnit.findFirst({
    where: eq(housingUnit.id, currentPlacement.housingUnitId),
  })
  if (oldUnit?.status === 'FULL') {
    await tx
      .update(housingUnit)
      .set({ status: 'AVAILABLE' })
      .where(eq(housingUnit.id, currentPlacement.housingUnitId))
  }

  await markUnitFullIfNoSpotTx(tx, targetHousingUnitId)

  return {
    fromHousingUnitId: currentPlacement.housingUnitId,
    newPlacementId,
    moveOutInspectionId,
  }
}

// =============================================================================
// Finishing a move that was started and never completed
// =============================================================================

export interface PlaceWithoutPlacementInput {
  residentId: string
  targetHousingUnitId: string
  targetSpotId: string
  notes?: string | null
}

export interface PlaceWithoutPlacementResult {
  newPlacementId: string
  /** The unit of the move that was left unfinished, if this finishes one. */
  fromHousingUnitId: string | null
  moveOutInspectionId: string | null
  /** The placement whose move this finishes (for the audit), if any. */
  finishedPlacementId: string | null
  wasUnfinishedMove: boolean
}

/**
 * Place a person who has NO active placement into a free spot: the stranded
 * mid-move person («Umzug nicht abgeschlossen»), or a linked person moving
 * along who was not yet housed. For the stranded, the room they left gets its
 * move-out inspection now if none is open (the move that freed it may predate
 * inspections, or have been closed by hand).
 */
export async function placeWithoutPlacementTx(
  tx: Tx,
  input: PlaceWithoutPlacementInput,
  actorId: string | null,
): Promise<PlaceWithoutPlacementResult> {
  const { residentId, targetHousingUnitId, targetSpotId } = input

  const person = await tx.query.resident.findFirst({
    where: eq(residentTable.id, residentId),
    columns: { id: true, status: true },
  })
  if (!person || person.status === 'EXITED') throw new Error('Resident not found')

  const placements = await tx.query.placement.findMany({
    where: eq(placementTable.residentId, residentId),
    columns: {
      id: true,
      status: true,
      endReason: true,
      startDate: true,
      endDate: true,
      housingUnitId: true,
      spotId: true,
    },
  })
  if (placements.some((p) => p.status === 'ACTIVE')) {
    throw new Error('Resident already has an active placement and cannot be transferred this way')
  }

  await assertTargetSpotFreeTx(tx, targetHousingUnitId, targetSpotId)

  const wasUnfinishedMove = isUnfinishedMove(person.status, placements)
  const latest = latestPlacement(placements)
  let moveOutInspectionId: string | null = null
  if (wasUnfinishedMove && latest && endedAsMove(latest)) {
    moveOutInspectionId = await openMoveOutInspectionTx(
      tx,
      { id: latest.id, housingUnitId: latest.housingUnitId, spotId: latest.spotId },
      actorId,
    )
  }

  const notes = input.notes || ''
  const newPlacementId = await startPlacementTx(tx, {
    residentId,
    targetHousingUnitId,
    targetSpotId,
    placementNotes: (wasUnfinishedMove && latest
      ? `Umzug abgeschlossen (von ${latest.housingUnitId}). ${notes}`
      : notes
    ).trim(),
  })

  await tx.update(residentTable).set({ status: 'PLACED' }).where(eq(residentTable.id, residentId))
  await markUnitFullIfNoSpotTx(tx, targetHousingUnitId)

  return {
    newPlacementId,
    fromHousingUnitId: wasUnfinishedMove && latest ? latest.housingUnitId : null,
    moveOutInspectionId,
    finishedPlacementId: wasUnfinishedMove && latest ? latest.id : null,
    wasUnfinishedMove,
  }
}
