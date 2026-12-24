/**
 * The invented board: written by `writeDemoBoard`, cleared here.
 * @see src/lib/simulation/demo-board.ts
 */
import { and, eq, inArray, ne, notInArray } from 'drizzle-orm'
import {
  clientFoundListing,
  externalApplication,
  listingCorrection,
  opportunity,
  opportunityApplication,
  resident,
  trialCheckIn,
} from '@/lib/db'
import { writeDemoBoard } from '@/lib/simulation/demo-board'
import type { SimulationContext, SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

export async function simulateBoard(ctx: SimulationContext) {
  const clientId = ctx.clientPersonaResidentId
  const jobcoachId = ctx.staffByPersona.get('jobcoach')
  const coordinatorId = ctx.staffByPersona.get('freiwilligenarbeit')
  if (!clientId || !jobcoachId || !coordinatorId)
    return { written: 0, reason: 'demo personas missing' }
  return writeDemoBoard(ctx.db, {
    now: ctx.now,
    clientId,
    jobcoachId,
    coordinatorId,
    otherResidentIds: ctx.residentIds.filter((id) => id !== clientId).slice(0, 12),
  })
}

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
  const realReferences = db
    .select({ id: opportunityApplication.opportunityId })
    .from(opportunityApplication)
    .innerJoin(resident, eq(opportunityApplication.residentId, resident.id))
    .where(ne(resident.isSimulated, true))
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
    {
      label: 'simulated offers',
      query: db
        .delete(opportunity)
        .where(and(eq(opportunity.isSimulated, true), notInArray(opportunity.id, realReferences))),
    },
  ]
}
