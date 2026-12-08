/**
 * Moving a person and what a vacated room sets in motion — the database side.
 *
 * `moveResidentTx` is the body `transferPlacement` always ran, lifted out so
 * the transfer-request flow (one person or a household together) runs the
 * SAME move inside its own transaction instead of a second copy of it. Every
 * ended or transferred placement opens its room's move-out inspection here,
 * so no path that frees a room can forget it.
 */

import { and, eq, ne } from 'drizzle-orm'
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
import { moveOutInspectionValues } from './inspections'

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export type EndReasonId = 'NATURAL' | 'CONFLICT' | 'REQUEST' | 'CAPACITY' | 'UPGRADE' | 'OTHER'

/**
 * Open the move-out inspection for a placement that just ended. Idempotent:
 * the unique (sourcePlacementId, kind) index turns a retry into a no-op.
 * Returns the new inspection's id, or null if one already existed.
 */
export async function openMoveOutInspectionTx(
  tx: Tx,
  ended: { id: string; housingUnitId: string; spotId: string | null },
  actorId: string | null,
): Promise<string | null> {
  const [row] = await tx
    .insert(inspection)
    .values(moveOutInspectionValues(ended, actorId))
    .onConflictDoNothing()
    .returning({ id: inspection.id })
  return row?.id ?? null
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

  // 6. Compatibility with the people already at the target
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

  // 7. The new placement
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
      placementNotes: `Verlegt von ${currentPlacement.housingUnitId}. ${notes || ''}`.trim(),
    })
    .returning({ id: placementTable.id })

  // 8. The new spot is taken
  await tx
    .update(placementSpot)
    .set({ status: 'OCCUPIED' })
    .where(eq(placementSpot.id, targetSpotId))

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

  const newUnit = await tx.query.housingUnit.findFirst({
    where: eq(housingUnit.id, targetHousingUnitId),
    with: {
      spots: {
        where: and(eq(placementSpot.status, 'AVAILABLE'), ne(placementSpot.type, 'ROOM')),
      },
    },
  })
  if (newUnit && newUnit.spots.length === 0) {
    await tx
      .update(housingUnit)
      .set({ status: 'FULL' })
      .where(eq(housingUnit.id, targetHousingUnitId))
  }

  return {
    fromHousingUnitId: currentPlacement.housingUnitId,
    newPlacementId: created.id,
    moveOutInspectionId,
  }
}
