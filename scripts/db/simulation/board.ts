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
 *
 * The RESET is not a no-op: a demo persona signed in through /demo can still
 * apply, check in or report a find by hand, and those rows hang off a
 * simulated resident. `boardResetSteps` removes them — and the corrections a
 * simulated check-in raised on a REAL listing, which would otherwise outlive
 * it (`ListingCorrection.checkInId` is `set null`).
 */
import { inArray } from 'drizzle-orm'
import {
  clientFoundListing,
  externalApplication,
  listingCorrection,
  opportunityApplication,
  trialCheckIn,
} from '@/lib/db'
import type { SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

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

/**
 * `--reset` for S1, children first. Listings themselves are never deleted:
 * a listing a simulated client "found" may since have been reviewed and
 * published by a real coach, so only the finder row goes.
 */
export function boardResetSteps(db: SimulationDb): ResetStep[] {
  const sim = simulatedParents(db)
  const simApplications = db
    .select({ id: opportunityApplication.id })
    .from(opportunityApplication)
    .where(inArray(opportunityApplication.residentId, sim.residents))
  const simCheckIns = db
    .select({ id: trialCheckIn.id })
    .from(trialCheckIn)
    .where(inArray(trialCheckIn.applicationId, simApplications))
  return [
    {
      label: 'listing corrections raised by simulated check-ins',
      query: db.delete(listingCorrection).where(inArray(listingCorrection.checkInId, simCheckIns)),
    },
    {
      label: 'trial check-ins',
      query: db.delete(trialCheckIn).where(inArray(trialCheckIn.applicationId, simApplications)),
    },
    {
      label: 'opportunity applications',
      query: db
        .delete(opportunityApplication)
        .where(inArray(opportunityApplication.residentId, sim.residents)),
    },
    {
      label: 'external applications',
      query: db
        .delete(externalApplication)
        .where(inArray(externalApplication.residentId, sim.residents)),
    },
    {
      label: 'client-found listing finders',
      query: db
        .delete(clientFoundListing)
        .where(inArray(clientFoundListing.residentId, sim.residents)),
    },
  ]
}
