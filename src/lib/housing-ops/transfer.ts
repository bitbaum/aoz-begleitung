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

// =============================================================================
// The movers a form names — and who is offered as one
// =============================================================================

/**
 * `move` = someone living somewhere now (the id is their ACTIVE placement);
 * `place` = someone without one (the id is the resident) — a move left
 * unfinished, or a linked person coming along who was not housed.
 */
export type MoverKind = 'move' | 'place'

const ID = /^[^\s:]{1,64}$/

/** The form field name — and the id planMoves keys a mover by. */
export function moverKey(kind: MoverKind, id: string): string {
  return `${kind}:${id}`
}

export function parseMoverKey(key: string): { kind: MoverKind; id: string } | null {
  const match = /^(move|place):(.+)$/.exec(key)
  if (!match || !ID.test(match[2])) return null
  return { kind: match[1] as MoverKind, id: match[2] }
}

/** Every `move:` / `place:` field of a form, with its chosen spot ('' = next free). */
export function parseMovers(form: { keys(): Iterable<string>; get(name: string): unknown }) {
  const out: RequestedMove[] = []
  for (const key of form.keys()) {
    if (!parseMoverKey(key)) continue
    const value = form.get(key)
    out.push({ placementId: key, targetSpotId: typeof value === 'string' && value ? value : null })
  }
  return out
}

export interface OfferedMover {
  /** `moverKey(...)` — the form field. */
  key: string
  residentId: string
  name: string
  /** The person this move is about: always moves, cannot be unticked. */
  fixed: boolean
  /** Ticked when the form opens (a linked person from the same flat). */
  preselected: boolean
  /** Shown next to the name: why they are offered (linked, where they live). */
  note: string | null
}

export interface MoverCandidate {
  residentId: string
  name: string
  /** ACTIVE placement, or null for someone not housed. */
  placementId: string | null
  housingUnitId: string | null
  unitCode: string | null
}

/**
 * Who the transfer form offers: the person first (fixed), then their
 * flatmates, then the people linked to them (lebt/zieht zusammen mit) wherever
 * they live. A linked person in the SAME flat is pre-ticked — they are the
 * household that moves together; a linked person elsewhere is offered, not
 * assumed. A linked person who has left (EXITED) is not offered: there is
 * nobody to move. Everyone appears once.
 */
export function offeredMovers(input: {
  mover: MoverCandidate
  flatmates: readonly MoverCandidate[]
  linked: readonly (MoverCandidate & { kindLabel: string; hasLeft?: boolean })[]
  labels: { livesElsewhere: (unitCode: string) => string; notHoused: string }
}): OfferedMover[] {
  const { mover, flatmates, labels } = input
  const linked = input.linked.filter((link) => !link.hasLeft)
  const keyOf = (c: MoverCandidate) =>
    c.placementId ? moverKey('move', c.placementId) : moverKey('place', c.residentId)
  const linkedById = new Map(linked.map((l) => [l.residentId, l]))
  const seen = new Set<string>([mover.residentId])
  const out: OfferedMover[] = [
    {
      key: keyOf(mover),
      residentId: mover.residentId,
      name: mover.name,
      fixed: true,
      preselected: true,
      note: null,
    },
  ]
  for (const mate of flatmates) {
    if (seen.has(mate.residentId)) continue
    seen.add(mate.residentId)
    const link = linkedById.get(mate.residentId)
    out.push({
      key: keyOf(mate),
      residentId: mate.residentId,
      name: mate.name,
      fixed: false,
      preselected: !!link && mover.housingUnitId !== null,
      note: link ? link.kindLabel : null,
    })
  }
  for (const link of linked) {
    if (seen.has(link.residentId)) continue
    seen.add(link.residentId)
    const sameFlat = mover.housingUnitId !== null && link.housingUnitId === mover.housingUnitId
    out.push({
      key: keyOf(link),
      residentId: link.residentId,
      name: link.name,
      fixed: false,
      preselected: sameFlat,
      note: [
        link.kindLabel,
        sameFlat ? null : link.unitCode ? labels.livesElsewhere(link.unitCode) : labels.notHoused,
      ]
        .filter(Boolean)
        .join(' · '),
    })
  }
  return out
}
