/**
 * The invented board: written by `writeDemoBoard`, cleared here.
 * @see src/lib/simulation/demo-board.ts
 */
import { and, eq, inArray, ne, notInArray, notLike } from 'drizzle-orm'
import {
  careAssignment,
  careerProfile,
  clientFoundListing,
  externalApplication,
  jobLead,
  listingCorrection,
  opportunity,
  opportunityApplication,
  resident,
  trialCheckIn,
} from '@/lib/db'
import { listingId, planCaseloadApplications, writeDemoBoard } from '@/lib/simulation/demo-board'
import { writeDemoWork } from '@/lib/simulation/demo-work'
import { simId, type SimulationContext, type SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

export async function simulateBoard(ctx: SimulationContext) {
  const clientId = ctx.clientPersonaResidentId
  const jobcoachId = ctx.staffByPersona.get('jobcoach')
  const coordinatorId = ctx.staffByPersona.get('freiwilligenarbeit')
  if (!clientId || !jobcoachId || !coordinatorId)
    return { written: 0, reason: 'demo personas missing' }
  const board = await writeDemoBoard(ctx.db, {
    now: ctx.now,
    clientId,
    jobcoachId,
    coordinatorId,
    otherResidentIds: ctx.residentIds.filter((id) => id !== clientId).slice(0, 12),
  })
  if (board.written === 0) return board
  await writeDemoWork(ctx.db, { clientId, placeId: listingId('warehouse'), now: ctx.now })
  const written =
    (await writeCaseload(ctx, 'jobcoach', jobcoachId)) +
    (await writeCaseload(ctx, 'coordinator', coordinatorId))
  return { ...board, written: board.written + written }
}

/** Where the people on a specialist's list stand: most of them already have a place. */
async function writeCaseload(
  { db, now, clientPersonaResidentId }: SimulationContext,
  desk: 'jobcoach' | 'coordinator',
  staffId: string,
): Promise<number> {
  const caseload = await db
    .select({
      id: resident.id,
      createdAt: resident.createdAt,
      goalTasks: careerProfile.goalTasks,
    })
    .from(careAssignment)
    .innerJoin(resident, eq(careAssignment.residentId, resident.id))
    .leftJoin(careerProfile, eq(careerProfile.residentId, resident.id))
    .where(and(eq(careAssignment.staffId, staffId), eq(resident.isSimulated, true)))
    .orderBy(resident.id)
  // Whoever the board itself already gave a request keeps just that one.
  const prefix = simId('case', desk)
  const taken = new Set(
    (
      await db
        .select({ residentId: opportunityApplication.residentId })
        .from(opportunityApplication)
        .innerJoin(resident, eq(opportunityApplication.residentId, resident.id))
        .where(
          and(eq(resident.isSimulated, true), notLike(opportunityApplication.id, 'sim-case-%')),
        )
    ).map((row) => row.residentId),
  )
  const rows = planCaseloadApplications({
    people: caseload.filter((row) => row.id !== clientPersonaResidentId && !taken.has(row.id)),
    desk,
    staffId,
    now,
  })
  for (const { residentId, ...values } of rows) {
    await db
      .insert(opportunityApplication)
      .values({ id: `${prefix}-${residentId}`, residentId, ...values })
      .onConflictDoUpdate({ target: opportunityApplication.id, set: values })
  }
  return rows.length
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
      label: 'invented advertisements',
      query: db.delete(jobLead).where(eq(jobLead.isSimulated, true)),
    },
    {
      label: 'simulated offers',
      query: db
        .delete(opportunity)
        .where(and(eq(opportunity.isSimulated, true), notInArray(opportunity.id, realReferences))),
    },
  ]
}
