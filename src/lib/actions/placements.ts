'use server'

import { and, eq, inArray, ne } from 'drizzle-orm'
import {
  db,
  housingUnit,
  placement as placementTable,
  placementSpot,
  resident as residentTable,
  transferRequest,
  type Resident,
} from '@/lib/db'
import { logger } from '@/lib/logger'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { tellClient } from '@/lib/notices/client'
import { validateFormData, EndPlacementSchema, TransferPlacementSchema } from '@/lib/validation'
import { logAudit } from '@/lib/audit'
import { calculateCompatibility, saveBidirectionalAssessment } from '@/lib/compatibility'
import { toResidentProfile } from '@/lib/compatibility/convert'
import { calculateAverageScores } from '@/lib/compatibility/placement-scores'
import { DEFAULT_STATUSES } from '@/lib/config/thresholds'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { requirePermission } from '@/lib/auth'
import { moveResidentTx, openMoveOutInspectionTx } from '@/lib/housing-ops/move'
import { auditMoveOutInspection } from '@/lib/housing-ops/audit'
import { assertInWorld, residentIdInWorld } from '@/lib/simulation/world'

// Two worlds: every write names its resident and unit and checks both are of
// the acting user's world first (`assertInWorld` throws otherwise), so a /demo
// persona never moves a real person and real staff never touch a simulated one.

interface CreatePlacementInput {
  residentId: string
  housingUnitId: string
  spotId: string
  startDate: Date
  notes?: string
}

export async function createPlacement(
  input: CreatePlacementInput,
): Promise<{ success: boolean; placementId?: string; error?: string }> {
  const user = await requirePermission('placements:write')
  const { residentId, housingUnitId, spotId, startDate, notes } = input

  try {
    await assertInWorld(user, { residentIds: [residentId], housingUnitIds: [housingUnitId] })
    const placement = await db.transaction(async (tx) => {
      // 1. Validate resident exists
      const resident = await tx.query.resident.findFirst({
        where: eq(residentTable.id, residentId),
      })
      if (!resident) {
        throw new Error(ERROR_MESSAGES.RESIDENT_NOT_FOUND)
      }

      // 2. Prevent duplicate active placement
      const existingActivePlacement = await tx.query.placement.findFirst({
        where: and(eq(placementTable.residentId, residentId), eq(placementTable.status, 'ACTIVE')),
      })
      if (existingActivePlacement) {
        throw new Error(ERROR_MESSAGES.RESIDENT_HAS_ACTIVE_PLACEMENT)
      }

      // 3. Validate spot is available
      const spot = await tx.query.placementSpot.findFirst({
        where: eq(placementSpot.id, spotId),
      })
      // A spot of another unit (and so possibly of another world) is not this unit's spot.
      if (!spot || spot.housingUnitId !== housingUnitId) {
        throw new Error(ERROR_MESSAGES.SPOT_NOT_FOUND)
      }
      if (spot.status !== 'AVAILABLE') {
        throw new Error(ERROR_MESSAGES.SPOT_NOT_AVAILABLE)
      }

      // 4. Calculate compatibility scores with existing residents
      const existingPlacements = await tx.query.placement.findMany({
        where: and(
          eq(placementTable.housingUnitId, housingUnitId),
          eq(placementTable.status, 'ACTIVE'),
        ),
        with: { resident: true },
      })

      const { compatibilityScore, lifestyleScore, socialScore, practicalScore, riskScore } =
        calculateAverageScores(resident, existingPlacements)

      // 5. Create pair-wise compatibility assessments with each existing resident
      if (existingPlacements.length > 0) {
        const residentProfile = toResidentProfile(resident)

        for (const existingPlacement of existingPlacements) {
          // (`db.query`'s relation typing collapses to an untyped fallback for
          // this schema; at runtime `.resident` is one Resident row.)
          const otherProfile = toResidentProfile(existingPlacement.resident as unknown as Resident)
          const score = calculateCompatibility(residentProfile, otherProfile)
          await saveBidirectionalAssessment(tx, residentId, existingPlacement.residentId, score)
        }
      }

      // 6. Create the placement
      const [newPlacement] = await tx
        .insert(placementTable)
        .values({
          residentId,
          housingUnitId,
          spotId,
          startDate,
          status: DEFAULT_STATUSES.placement,
          compatibilityScore,
          lifestyleScore,
          socialScore,
          practicalScore,
          riskScore,
          placementNotes: notes,
        })
        .returning()

      // 7. Mark spot as occupied
      await tx.update(placementSpot).set({ status: 'OCCUPIED' }).where(eq(placementSpot.id, spotId))

      // 8. Update resident status
      await tx
        .update(residentTable)
        .set({ status: 'PLACED' })
        .where(eq(residentTable.id, residentId))

      // 9. Check if housing unit is now full
      const unit = await tx.query.housingUnit.findFirst({
        where: eq(housingUnit.id, housingUnitId),
        with: {
          spots: {
            where: and(eq(placementSpot.status, 'AVAILABLE'), ne(placementSpot.type, 'ROOM')),
          },
        },
      })
      if (unit && unit.spots.length === 0) {
        await tx
          .update(housingUnit)
          .set({ status: 'FULL' })
          .where(eq(housingUnit.id, housingUnitId))
      }

      return newPlacement
    })

    await logAudit({
      action: 'CREATE',
      entity: 'PLACEMENT',
      entityId: placement.id,
      userId: user.id,
      changes: { residentId, housingUnitId, spotId },
      reason: notes,
    })

    revalidatePath(`/residents/${residentId}`)
    revalidatePath(`/housing/${housingUnitId}`)
    revalidatePath('/placements')

    return { success: true, placementId: placement.id }
  } catch (error) {
    logger.errorWithCause('Failed to create placement', error, {
      residentId,
      housingUnitId,
      spotId,
    })
    const message = error instanceof Error ? error.message : 'Failed to create placement'
    return { success: false, error: message }
  }
}

export async function endPlacement(formData: FormData): Promise<void> {
  const user = await requirePermission('placements:write')
  const {
    placementId,
    residentId,
    endReason,
    notes,
    conflictGap,
    wasPredictable,
    relatedIncidentId,
  } = validateFormData(EndPlacementSchema, formData)
  await assertInWorld(user, { residentIds: [residentId] })

  let moveOutInspectionId: string | null = null
  try {
    await db.transaction(async (tx) => {
      const currentPlacement = await tx.query.placement.findFirst({
        where: and(
          eq(placementTable.id, placementId),
          residentIdInWorld(user, placementTable.residentId),
        ),
        with: { spot: true },
      })

      if (!currentPlacement || currentPlacement.status !== 'ACTIVE') {
        throw new Error('Placement not found or not active')
      }

      // Build update data, including conflict fields only when endReason is CONFLICT
      const updateData: {
        status: 'ENDED'
        endDate: Date
        endReason: typeof endReason
        placementNotes?: string
        conflictGap?: string
        wasPredictable?: boolean
        relatedIncidentId?: string
      } = {
        status: 'ENDED',
        endDate: new Date(),
        endReason,
        placementNotes: notes || undefined,
      }

      if (endReason === 'CONFLICT') {
        if (conflictGap) updateData.conflictGap = conflictGap
        if (wasPredictable !== null && wasPredictable !== undefined) {
          updateData.wasPredictable = wasPredictable
        }
        if (relatedIncidentId) updateData.relatedIncidentId = relatedIncidentId
      }

      await tx.update(placementTable).set(updateData).where(eq(placementTable.id, placementId))

      // Free up the old spot if there was one
      if (currentPlacement.spotId) {
        await tx
          .update(placementSpot)
          .set({ status: 'AVAILABLE' })
          .where(eq(placementSpot.id, currentPlacement.spotId))
      }

      // The vacated room is inspected before anyone else gets it.
      moveOutInspectionId = await openMoveOutInspectionTx(
        tx,
        {
          id: currentPlacement.id,
          housingUnitId: currentPlacement.housingUnitId,
          spotId: currentPlacement.spotId,
        },
        user.id,
      )

      // Update resident status back to ACTIVE (unplaced)
      await tx
        .update(residentTable)
        .set({ status: 'ACTIVE' })
        .where(eq(residentTable.id, residentId))

      // Update housing unit status if it was full
      if (currentPlacement.housingUnitId) {
        const unit = await tx.query.housingUnit.findFirst({
          where: eq(housingUnit.id, currentPlacement.housingUnitId),
        })
        if (unit?.status === 'FULL') {
          await tx
            .update(housingUnit)
            .set({ status: 'AVAILABLE' })
            .where(eq(housingUnit.id, currentPlacement.housingUnitId))
        }
      }
    })

    await logAudit({
      action: 'END',
      entity: 'PLACEMENT',
      entityId: placementId,
      userId: user.id,
      changes: { residentId, endReason },
      reason: notes || undefined,
    })
    await auditMoveOutInspection(moveOutInspectionId, placementId, user.id)
  } catch (error) {
    // Re-throw known validation errors from transaction
    if (
      error instanceof Error &&
      (error.message.includes('not found') || error.message.includes('not active'))
    ) {
      throw error
    }
    logger.errorWithCause('Failed to end placement', error, { placementId, residentId })
    throw new Error(ERROR_MESSAGES.PLACEMENT_END_ERROR)
  }

  revalidatePath(`/residents/${residentId}`)
  revalidatePath('/placements')
  redirect(`/residents/${residentId}?ended=true`)
}

export async function transferPlacement(formData: FormData): Promise<void> {
  const user = await requirePermission('placements:write')
  const {
    currentPlacementId,
    residentId,
    targetHousingUnitId,
    targetSpotId,
    transferReason,
    notes,
  } = validateFormData(TransferPlacementSchema, formData)
  // moveResidentTx checks the placement is this resident's and the spot this unit's.
  await assertInWorld(user, { residentIds: [residentId], housingUnitIds: [targetHousingUnitId] })

  let fromHousingUnitId: string
  let closedRequests: { id: string }[] = []
  try {
    // The move itself is shared with the transfer-request flow. @see housing-ops/move.ts
    const moved = await db.transaction(async (tx) => {
      // They have moved, so what they asked for is done.
      closedRequests = await tx
        .update(transferRequest)
        .set({
          status: 'COMPLETED',
          targetUnitId: targetHousingUnitId,
          reviewedBy: user.id,
          reviewedAt: new Date(),
        })
        .where(
          and(
            eq(transferRequest.residentId, residentId),
            inArray(transferRequest.status, ['PENDING', 'APPROVED']),
          ),
        )
        .returning({ id: transferRequest.id })
      return moveResidentTx(
        tx,
        {
          currentPlacementId,
          residentId,
          targetHousingUnitId,
          targetSpotId,
          transferReason,
          notes,
        },
        user.id,
      )
    })
    after(async () => {
      for (const request of closedRequests) await tellClient(residentId, 'TRANSFER', request.id)
    })
    fromHousingUnitId = moved.fromHousingUnitId
    await auditMoveOutInspection(moved.moveOutInspectionId, currentPlacementId, user.id)

    await logAudit({
      action: 'TRANSFER',
      entity: 'PLACEMENT',
      entityId: currentPlacementId,
      userId: user.id,
      changes: {
        residentId,
        fromHousingUnitId,
        toHousingUnitId: targetHousingUnitId,
        toSpotId: targetSpotId,
        transferReason,
      },
      reason: notes || undefined,
    })
  } catch (error) {
    // Re-throw known validation errors from transaction
    if (
      error instanceof Error &&
      (error.message.includes('not found') ||
        error.message.includes('not active') ||
        error.message.includes('not available') ||
        error.message.includes('cannot be transferred'))
    ) {
      throw error
    }
    logger.errorWithCause('Failed to transfer placement', error, {
      currentPlacementId,
      residentId,
      targetHousingUnitId,
    })
    throw new Error(ERROR_MESSAGES.TRANSFER_ERROR)
  }

  revalidatePath(`/residents/${residentId}`)
  revalidatePath('/placements')
  revalidatePath(`/housing/${fromHousingUnitId}`)
  revalidatePath(`/housing/${targetHousingUnitId}`)
  redirect(`/residents/${residentId}?transferred=true`)
}
