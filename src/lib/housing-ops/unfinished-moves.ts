/**
 * «Umzug nicht abgeschlossen» — a person whose move was started and never
 * finished: the old placement was closed as a move (TRANSFERRED, or ENDED
 * because the person asked to move) and no new one was ever opened.
 *
 * They fall through every other screen: matching lists them as unplaced like
 * a newcomer, and /transfer-requests/complete refused them ("keine aktive
 * Platzierung"), because the move it wanted to carry out had half happened.
 * This module decides who they are; `queries.ts` lists them for the housing
 * manager, and `completeTransfer` places them (`place:<residentId>`).
 *
 * Pure, so the rule is a unit test.
 */

/**
 * Still with AOZ: in care, or flagged «Umgezogen» (TRANSFERRED) — the status a
 * half-finished move can leave behind. Only EXITED is gone.
 */
export const MOVING_RESIDENT_STATUSES = ['ACTIVE', 'PLACED', 'TRANSFERRED'] as const

/** The end reasons that mean "this person was moving", not "this person left". */
export const MOVE_END_REASONS = ['REQUEST'] as const

export interface PlacementFact {
  status: 'ACTIVE' | 'ENDED' | 'TRANSFERRED'
  endReason: string | null
  startDate: Date
  endDate: Date | null
}

/** The placement that happened last: latest start, then latest end. */
export function latestPlacement<P extends PlacementFact>(placements: readonly P[]): P | null {
  let latest: P | null = null
  for (const p of placements) {
    if (
      !latest ||
      p.startDate.getTime() > latest.startDate.getTime() ||
      (p.startDate.getTime() === latest.startDate.getTime() &&
        (p.endDate?.getTime() ?? Infinity) > (latest.endDate?.getTime() ?? Infinity))
    ) {
      latest = p
    }
  }
  return latest
}

/** Did this placement close as a MOVE (rather than as the person leaving)? */
export function endedAsMove(p: PlacementFact): boolean {
  if (p.status === 'TRANSFERRED') return true
  return (
    p.status === 'ENDED' &&
    p.endReason !== null &&
    (MOVE_END_REASONS as readonly string[]).includes(p.endReason)
  )
}

/**
 * Stranded mid-move: still with AOZ, no ACTIVE placement, and the placement
 * that happened last closed as a move. Someone who left AOZ (EXITED) or whose
 * last placement ended for another reason (conflict, capacity…) is unplaced,
 * not mid-move — matching handles them.
 */
export function isUnfinishedMove(
  residentStatus: string,
  placements: readonly PlacementFact[],
): boolean {
  if (!(MOVING_RESIDENT_STATUSES as readonly string[]).includes(residentStatus)) return false
  if (placements.some((p) => p.status === 'ACTIVE')) return false
  const latest = latestPlacement(placements)
  return latest !== null && endedAsMove(latest)
}
