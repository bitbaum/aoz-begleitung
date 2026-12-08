/**
 * Completing a move — pure rules for the transfer flow.
 *
 * Approving a transfer request used to change a status and nothing else: the
 * person stayed in the old unit and no request ever reached COMPLETED or
 * CANCELLED. The flow now ends in the move itself; these are its decisions.
 */

import { z } from 'zod'

export type TransferRequestStatusId = 'PENDING' | 'APPROVED' | 'DENIED' | 'COMPLETED' | 'CANCELLED'

/** A request is carried out once it has been approved — never straight from PENDING. */
export function canCompleteTransferRequest(status: TransferRequestStatusId): boolean {
  return status === 'APPROVED'
}

/** Withdrawn before anyone moved: open or approved, not yet carried out. */
export const CANCELLABLE_TRANSFER_STATUSES = ['PENDING', 'APPROVED'] as const

export function canCancelTransferRequest(status: TransferRequestStatusId): boolean {
  return (CANCELLABLE_TRANSFER_STATUSES as readonly string[]).includes(status)
}

// =============================================================================
// A unit created on the way — the person moves somewhere not yet in the system
// =============================================================================

export const MAX_INLINE_ROOMS = 12

export const NewUnitInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Bitte einen Code angeben')
    .max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9-_.]*$/, 'Nur Buchstaben, Ziffern, - _ .'),
  address: z.string().trim().min(3, 'Bitte eine Adresse angeben').max(200),
  rooms: z.coerce.number().int().min(1).max(MAX_INLINE_ROOMS),
})
export type NewUnitInput = z.infer<typeof NewUnitInputSchema>

/**
 * The unit row and one private room per room. Only what the move needs; the
 * rest (kitchen, accessibility, quiet hours) is completed on the unit page and
 * keeps the schema's defaults until then.
 */
export function newUnitRows(input: NewUnitInput) {
  const unit = {
    code: input.code,
    address: input.address,
    totalBeds: input.rooms,
    totalRooms: input.rooms,
    sharedRooms: 0,
    privateRooms: input.rooms,
    sharedBathrooms: 1,
    privateBathrooms: 0,
    status: 'AVAILABLE' as const,
  }
  const spots = Array.from({ length: input.rooms }, (_, i) => ({
    code: `Z${i + 1}`,
    label: `Zimmer ${i + 1}`,
    type: 'PRIVATE_ROOM' as const,
    status: 'AVAILABLE' as const,
  }))
  return { unit, spots }
}

// =============================================================================
// Who goes where — one person, or a household together
// =============================================================================

export interface RequestedMove {
  placementId: string
  /** Empty = take the next free spot in the target unit. */
  targetSpotId?: string | null
}

export type MovePlan =
  | { ok: true; moves: { placementId: string; targetSpotId: string }[] }
  | {
      ok: false
      error: 'empty' | 'duplicatePlacement' | 'duplicateSpot' | 'unavailable' | 'noSpot'
    }

export const MOVE_PLAN_ERROR_TEXT: Record<Exclude<MovePlan, { ok: true }>['error'], string> = {
  empty: 'Bitte mindestens eine Person auswählen.',
  duplicatePlacement: 'Eine Person ist doppelt ausgewählt.',
  duplicateSpot: 'Zwei Personen sind demselben Platz zugeteilt.',
  unavailable: 'Ein gewählter Platz ist nicht frei.',
  noSpot: 'In der Zielunterkunft sind nicht genug Plätze frei.',
}

/**
 * Give every mover a distinct free spot: chosen ones are checked, the rest get
 * the free spots left over, in the order the unit lists them.
 */
export function planMoves(
  requested: readonly RequestedMove[],
  availableSpotIds: readonly string[],
): MovePlan {
  if (requested.length === 0) return { ok: false, error: 'empty' }
  const placements = new Set(requested.map((move) => move.placementId))
  if (placements.size !== requested.length) return { ok: false, error: 'duplicatePlacement' }

  const free = new Set(availableSpotIds)
  const taken = new Set<string>()
  for (const move of requested) {
    if (!move.targetSpotId) continue
    if (!free.has(move.targetSpotId)) return { ok: false, error: 'unavailable' }
    if (taken.has(move.targetSpotId)) return { ok: false, error: 'duplicateSpot' }
    taken.add(move.targetSpotId)
  }

  const leftover = availableSpotIds.filter((id) => !taken.has(id))
  const moves: { placementId: string; targetSpotId: string }[] = []
  for (const move of requested) {
    const targetSpotId = move.targetSpotId || leftover.shift()
    if (!targetSpotId) return { ok: false, error: 'noSpot' }
    moves.push({ placementId: move.placementId, targetSpotId })
  }
  return { ok: true, moves }
}
