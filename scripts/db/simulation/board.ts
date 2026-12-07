/**
 * Simulation hook for the board (S1). Writes NOTHING — deliberately.
 *
 * Real listings stay REAL. The board is read by real clients deciding where to
 * spend a day of their lives, so a simulated employer on it is a lie told to
 * exactly the people this product exists for: someone would tap «Ich habe
 * Interesse» on a place that does not exist, and a coach would spend an hour
 * finding that out. This is the reason the invented demo world was removed
 * (README, 2026-10-01), and it applies with more force here than anywhere.
 *
 * What simulated board data WOULD be, if a simulation ever needs it — every
 * row tied to a simulated resident, never visible on the open board:
 *  - OpportunityApplication rows from simulated residents to EXISTING real
 *    listings? No: those would appear in real coaches' queues and seat counts.
 *    Only to listings that are themselves simulated AND never PUBLISHED.
 *  - ExternalApplication rows ("applied elsewhere") for simulated residents —
 *    self-contained, read only on that resident's own page and the coach's
 *    review; safe if the resident is marked simulated.
 *  - TrialCheckIn / ListingCorrection rows only on simulated, unpublished
 *    listings, so no real listing ever shows a correction nobody made.
 *  - ClientFoundListing: none — a "find" creates a listing a desk would review.
 *  - PartnerLink / PartnerListing: none — a partner is a real organisation.
 *
 * Until a simulation needs any of this, the hook is a documented no-op.
 */

export interface BoardSimulationContext {
  /** The database handle the simulation runner uses. Unused: nothing is written. */
  db: unknown
  residents: { id: string; isSimulated: boolean }[]
}

export interface BoardSimulationResult {
  written: 0
  reason: string
}

export async function simulateBoard(ctx: BoardSimulationContext): Promise<BoardSimulationResult> {
  void ctx
  return {
    written: 0,
    reason: 'Real listings stay real: the board is never seeded with invented employers.',
  }
}
