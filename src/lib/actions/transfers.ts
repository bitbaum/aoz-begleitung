'use server'

import {
  db,
  housingUnit,
  isUniqueViolation,
  placement,
  placementSpot,
  transferRequest,
} from '@/lib/db'
import { and, count, desc, eq, inArray, ne } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { z } from 'zod'
import { idSchema } from '@/lib/validation/schemas'
import { EndReasonSchema } from '@/lib/validation'
import { moveResidentTx, placeWithoutPlacementTx } from '@/lib/housing-ops/move'
import { auditMoveOutInspection } from '@/lib/housing-ops/audit'
import {
  MOVE_PLAN_ERROR_TEXT,
  NewUnitInputSchema,
  CANCELLABLE_TRANSFER_STATUSES,
  canCompleteTransferRequest,
  newUnitRows,
  moverKey,
  parseMovers,
  parseMoverKey,
  planMoves,
} from '@/lib/housing-ops/transfer'
import { tellClient } from '@/lib/notices/client'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { requireStaffAuth } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import type { ReviewTransferRequestInput } from '@/lib/validation/transfer'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'
import {
  assertInWorld,
  residentIdInWorld,
  viewerWorld,
  WorldMismatchError,
} from '@/lib/simulation/world'

// Two worlds: a request belongs to its resident's world. Reads list only the
// viewer's; writes match only the viewer's rows (an other-world id behaves
// exactly like an unknown one), and a unit created on the way inherits the
// mover's world.

/** Who wants to move, and why: for those who may see placements, not for every account. */
function assertMayReadTransfers(user: Parameters<typeof hasPermission>[0]) {
  if (!hasPermission(user, 'placements:read')) {
    throw new Error(ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS)
  }
}

export async function getTransferRequests(status: string | undefined, limit: number) {
  const user = await requireStaffAuth()
  assertMayReadTransfers(user)
  const where = and(
    residentIdInWorld(user, transferRequest.residentId),
    status
      ? eq(
          transferRequest.status,
          status as 'PENDING' | 'APPROVED' | 'DENIED' | 'COMPLETED' | 'CANCELLED',
        )
      : undefined,
  )

  return db.query.transferRequest.findMany({
    where,
    with: {
      resident: { columns: { ...RESIDENT_NAME_SELECT, supportLevel: true } },
      currentPlacement: {
        columns: { id: true },
        with: {
          housingUnit: { columns: { id: true, code: true, address: true } },
        },
      },
      targetUnit: { columns: { id: true, code: true, address: true } },
    },
    orderBy: [desc(transferRequest.createdAt)],
    limit,
  })
}

/** How many requests there are per status, in the signed-in colleague's world. */
export async function countTransferRequests(): Promise<Record<string, number>> {
  const user = await requireStaffAuth()
  assertMayReadTransfers(user)
  const rows = await db
    .select({ status: transferRequest.status, total: count() })
    .from(transferRequest)
    .where(residentIdInWorld(user, transferRequest.residentId))
    .groupBy(transferRequest.status)
  return Object.fromEntries(rows.map((row) => [row.status, row.total]))
}

async function reviewTransferRequest(
  input: ReviewTransferRequestInput,
  decision: 'APPROVED' | 'DENIED',
): Promise<{ success: boolean; error?: string }> {
  const user = await requireStaffAuth()
  // Deciding where someone lives is placements:write — the same verb the
  // dashboard queue and the nav item are gated on. It took a session alone.
  if (!hasPermission(user, 'placements:write')) {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }

  try {
    // Atomic guard: only PENDING rows are eligible. Prevents two staff members
    // concurrently approving + denying (or both approving) the same request.
    const updated = await db
      .update(transferRequest)
      .set({
        status: decision,
        staffNotes: input.staffNotes,
        reviewedBy: user.id,
        reviewedAt: new Date(),
      })
      .where(
        and(
          eq(transferRequest.id, input.requestId),
          eq(transferRequest.status, 'PENDING'),
          residentIdInWorld(user, transferRequest.residentId),
        ),
      )
      .returning({ id: transferRequest.id, residentId: transferRequest.residentId })

    if (updated.length === 0) {
      const exists = await db.query.transferRequest.findFirst({
        where: and(
          eq(transferRequest.id, input.requestId),
          residentIdInWorld(user, transferRequest.residentId),
        ),
        columns: { id: true },
      })
      return {
        success: false,
        error: exists
          ? 'Anfrage wurde bereits bearbeitet'
          : ERROR_MESSAGES.TRANSFER_REQUEST_NOT_FOUND,
      }
    }

    await logAudit({
      action: 'UPDATE',
      entity: 'TRANSFER_REQUEST',
      entityId: input.requestId,
      userId: user.id,
      changes: { status: decision, staffNotes: input.staffNotes },
    })

    after(() => tellClient(updated[0].residentId, 'TRANSFER', input.requestId))
    revalidatePath('/transfer-requests')
    return { success: true }
  } catch (error) {
    logger.errorWithCause(`Failed to ${decision.toLowerCase()} transfer request`, error, {
      requestId: input.requestId,
    })
    return { success: false, error: ERROR_MESSAGES.TRANSFER_REQUEST_REVIEW_ERROR }
  }
}

export async function approveTransferRequest(input: ReviewTransferRequestInput) {
  return reviewTransferRequest(input, 'APPROVED')
}

export async function denyTransferRequest(input: ReviewTransferRequestInput) {
  return reviewTransferRequest(input, 'DENIED')
}

// ── S3 housing ops ── carrying a move out, and withdrawing a request.
//
// Approval used to be the end of the road: a status changed, nobody moved, and
// nothing ever wrote COMPLETED or CANCELLED. `completeTransfer` runs the move
// itself — one person, or a household together into one unit — optionally into
// a unit created on the way, and closes the request in the same transaction.

export interface CompleteTransferState {
  ok?: boolean
  error?: string
}

const CompleteTransferSchema = z.object({
  requestId: idSchema.optional(),
  targetUnitId: idSchema.optional(),
  transferReason: EndReasonSchema,
  notes: z.string().trim().max(2000).optional(),
})

export async function completeTransfer(
  _previous: CompleteTransferState,
  formData: FormData,
): Promise<CompleteTransferState> {
  const user = await requireStaffAuth()
  if (!hasPermission(user, 'placements:write')) {
    return { error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }
  const field = (name: string) => {
    const value = formData.get(name)
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
  }
  const parsed = CompleteTransferSchema.safeParse({
    requestId: field('requestId'),
    targetUnitId: field('targetUnitId'),
    transferReason: field('transferReason') ?? 'REQUEST',
    notes: field('notes'),
  })
  if (!parsed.success) return { error: 'Die Angaben sind unvollständig.' }
  const { requestId, transferReason, notes } = parsed.data

  // Movers: `move:<placementId>` for someone who lives somewhere now, and
  // `place:<residentId>` for someone without an active placement (a move left
  // unfinished, or a linked person coming along). Value = the chosen spot
  // ('' = next free one). Keys are prefixed so planMoves sees one id space.
  const requested = parseMovers(formData)
  const newUnit =
    field('newUnitCode') !== undefined
      ? NewUnitInputSchema.safeParse({
          code: field('newUnitCode'),
          address: field('newUnitAddress'),
          rooms: field('newUnitRooms'),
        })
      : null
  if (newUnit && !newUnit.success) {
    return { error: newUnit.error.issues[0]?.message ?? 'Neue Unterkunft: Angaben fehlen.' }
  }
  if (!newUnit && !parsed.data.targetUnitId) return { error: 'Bitte eine Zielunterkunft wählen.' }

  if (requestId) {
    const request = await db.query.transferRequest.findFirst({
      where: and(
        eq(transferRequest.id, requestId),
        residentIdInWorld(user, transferRequest.residentId),
      ),
      columns: { status: true, currentPlacementId: true },
    })
    if (!request) return { error: ERROR_MESSAGES.TRANSFER_REQUEST_NOT_FOUND }
    if (!canCompleteTransferRequest(request.status)) {
      return { error: 'Nur eine genehmigte Anfrage kann umgesetzt werden.' }
    }
    // The person who asked is always among the movers.
    if (
      request.currentPlacementId &&
      !requested.some((m) => m.placementId === moverKey('move', request.currentPlacementId!))
    ) {
      return { error: 'Die anfragende Person muss mitziehen.' }
    }
  }

  // An existing target unit must be of the mover's (= the viewer's) world.
  if (!newUnit) {
    try {
      await assertInWorld(user, { housingUnitIds: [parsed.data.targetUnitId] })
    } catch (error) {
      if (error instanceof WorldMismatchError) return { error: ERROR_MESSAGES.UNIT_NOT_FOUND }
      throw error
    }
  }

  let result: {
    targetUnitId: string
    createdUnitId: string | null
    moved: {
      residentId: string
      placementId: string
      fromHousingUnitId: string | null
      inspectionId: string | null
      /** The ended placement the move-out inspection hangs off. */
      inspectionPlacementId: string | null
    }[]
  }
  try {
    result = await db.transaction(async (tx) => {
      let targetUnitId = parsed.data.targetUnitId ?? ''
      let createdUnitId: string | null = null
      if (newUnit?.success) {
        const rows = newUnitRows(newUnit.data)
        const [unit] = await tx
          .insert(housingUnit)
          .values({ ...rows.unit, isSimulated: viewerWorld(user) })
          .returning({ id: housingUnit.id })
        await tx
          .insert(placementSpot)
          .values(rows.spots.map((spot) => ({ ...spot, housingUnitId: unit.id })))
        targetUnitId = unit.id
        createdUnitId = unit.id
      }

      const freeSpots = await tx.query.placementSpot.findMany({
        where: and(
          eq(placementSpot.housingUnitId, targetUnitId),
          eq(placementSpot.status, 'AVAILABLE'),
          ne(placementSpot.type, 'ROOM'),
        ),
        columns: { id: true },
        orderBy: (spot, { asc }) => [asc(spot.code)],
      })
      const plan = planMoves(
        requested,
        freeSpots.map((spot) => spot.id),
      )
      if (!plan.ok) throw new TransferPlanError(MOVE_PLAN_ERROR_TEXT[plan.error])

      const moved = []
      for (const move of plan.moves) {
        const mover = parseMoverKey(move.placementId)
        if (!mover) throw new TransferPlanError('Eine ausgewählte Person gibt es nicht mehr.')
        if (mover.kind === 'place') {
          // Someone without a placement: of the viewer's world, then placed.
          try {
            await assertInWorld(user, { residentIds: [mover.id] })
          } catch (error) {
            if (error instanceof WorldMismatchError) {
              throw new TransferPlanError(ERROR_MESSAGES.RESIDENT_NOT_FOUND)
            }
            throw error
          }
          const done = await placeWithoutPlacementTx(
            tx,
            {
              residentId: mover.id,
              targetHousingUnitId: targetUnitId,
              targetSpotId: move.targetSpotId,
              notes,
            },
            user.id,
          )
          moved.push({
            residentId: mover.id,
            placementId: done.newPlacementId,
            fromHousingUnitId: done.fromHousingUnitId,
            inspectionId: done.moveOutInspectionId,
            inspectionPlacementId: done.finishedPlacementId,
          })
          continue
        }
        const current = await tx.query.placement.findFirst({
          where: and(eq(placement.id, mover.id), residentIdInWorld(user, placement.residentId)),
          columns: { residentId: true },
        })
        if (!current)
          throw new TransferPlanError('Eine ausgewählte Platzierung gibt es nicht mehr.')
        const done = await moveResidentTx(
          tx,
          {
            currentPlacementId: mover.id,
            residentId: current.residentId,
            targetHousingUnitId: targetUnitId,
            targetSpotId: move.targetSpotId,
            transferReason,
            notes,
          },
          user.id,
        )
        moved.push({
          residentId: current.residentId,
          placementId: mover.id,
          fromHousingUnitId: done.fromHousingUnitId,
          inspectionId: done.moveOutInspectionId,
          inspectionPlacementId: mover.id,
        })
      }

      if (requestId) {
        const closed = await tx
          .update(transferRequest)
          .set({
            status: 'COMPLETED',
            targetUnitId,
            reviewedBy: user.id,
            reviewedAt: new Date(),
          })
          .where(
            and(
              eq(transferRequest.id, requestId),
              eq(transferRequest.status, 'APPROVED'),
              residentIdInWorld(user, transferRequest.residentId),
            ),
          )
          .returning({ id: transferRequest.id })
        if (closed.length === 0) throw new TransferPlanError('Anfrage wurde bereits bearbeitet')
      }
      return { targetUnitId, createdUnitId, moved }
    })
  } catch (error) {
    if (error instanceof TransferPlanError) return { error: error.message }
    if (
      error instanceof Error &&
      /not found|not available|cannot be transferred/.test(error.message)
    ) {
      return {
        error: 'Ein Platz oder eine Platzierung hat sich inzwischen geändert. Bitte neu laden.',
      }
    }
    if (isUniqueViolation(error)) return { error: ERROR_MESSAGES.UNIT_CODE_EXISTS }
    logger.errorWithCause('Failed to complete transfer', error, { requestId })
    return { error: ERROR_MESSAGES.TRANSFER_ERROR }
  }

  if (result.createdUnitId) {
    await logAudit({
      action: 'CREATE',
      entity: 'HOUSING_UNIT',
      entityId: result.createdUnitId,
      userId: user.id,
      reason: 'Beim Umzug neu erfasst',
    })
  }
  for (const move of result.moved) {
    await logAudit({
      action: 'TRANSFER',
      entity: 'PLACEMENT',
      entityId: move.placementId,
      userId: user.id,
      changes: {
        residentId: move.residentId,
        fromHousingUnitId: move.fromHousingUnitId,
        toHousingUnitId: result.targetUnitId,
        transferReason,
        together: result.moved.length > 1,
      },
      reason: notes,
    })
    if (move.inspectionPlacementId) {
      await auditMoveOutInspection(move.inspectionId, move.inspectionPlacementId, user.id)
    }
    revalidatePath(`/residents/${move.residentId}`)
    if (move.fromHousingUnitId) revalidatePath(`/housing/${move.fromHousingUnitId}`)
  }
  if (requestId) {
    await logAudit({
      action: 'UPDATE',
      entity: 'TRANSFER_REQUEST',
      entityId: requestId,
      userId: user.id,
      changes: { status: 'COMPLETED', toHousingUnitId: result.targetUnitId },
    })
  }

  revalidatePath('/transfer-requests')
  revalidatePath('/placements')
  revalidatePath('/matching')
  revalidatePath('/')
  revalidatePath('/inspections')
  revalidatePath(`/housing/${result.targetUnitId}`)
  redirect(`/housing/${result.targetUnitId}?transferred=true`)
}

class TransferPlanError extends Error {}

export async function cancelTransferRequest(
  input: ReviewTransferRequestInput,
): Promise<{ success: boolean; error?: string }> {
  const user = await requireStaffAuth()
  if (!hasPermission(user, 'placements:write')) {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }
  const updated = await db
    .update(transferRequest)
    .set({
      status: 'CANCELLED',
      staffNotes: input.staffNotes,
      reviewedBy: user.id,
      reviewedAt: new Date(),
    })
    .where(
      and(
        eq(transferRequest.id, input.requestId),
        inArray(transferRequest.status, [...CANCELLABLE_TRANSFER_STATUSES]),
        residentIdInWorld(user, transferRequest.residentId),
      ),
    )
    .returning({ id: transferRequest.id, residentId: transferRequest.residentId })
  if (updated.length === 0) return { success: false, error: 'Anfrage wurde bereits bearbeitet' }
  after(() => tellClient(updated[0].residentId, 'TRANSFER', input.requestId))

  await logAudit({
    action: 'UPDATE',
    entity: 'TRANSFER_REQUEST',
    entityId: input.requestId,
    userId: user.id,
    changes: { status: 'CANCELLED', staffNotes: input.staffNotes },
  })
  revalidatePath('/transfer-requests')
  return { success: true }
}
