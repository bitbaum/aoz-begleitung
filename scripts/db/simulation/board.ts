/**
 * Demonstration offers belong only to the simulated world. They are visibly
 * labelled, never contact an employer and never enter a real staff queue.
 * Parent identities are checked in the database before any row is inserted.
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
  user,
} from '@/lib/db'
import { daysFrom, simId, type SimulationContext, type SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

export function buildBoardRows(ctx: {
  now: Date
  clientId: string
  jobcoachId: string
  coordinatorId: string
}) {
  const common = {
    createdAt: ctx.now,
    updatedAt: ctx.now,
    status: 'PUBLISHED' as const,
    isSimulated: true,
    organisation: 'Simulation — kein echter Betrieb',
    description:
      'Demoangebot zum Ausprobieren des Portals. Kein echter Einsatzplatz; es wird niemand kontaktiert.',
    location: 'Simulierter Einsatzort',
    seats: 3,
    startsAt: daysFrom(ctx.now, 14),
    endsAt: daysFrom(ctx.now, 90),
  }
  const work = {
    ...common,
    id: simId('offer', 'work'),
    kind: 'EMPLOYMENT' as const,
    title: 'Demo: Mitarbeit im Quartiercafé',
    hoursPerWeek: 12,
    permitRequirement: 'PERMIT_REQUIRED' as const,
    requirementNote:
      'Simuliertes Beispiel. Vor einem echten Stellenantritt prüft die zuständige Fachperson die Bewilligung.',
    typicalDay: 'Gäste begrüssen, einfache Vorbereitungen und gemeinsam aufräumen.',
    createdByUserId: ctx.jobcoachId,
    updatedByUserId: ctx.jobcoachId,
  }
  const volunteering = {
    ...common,
    id: simId('offer', 'volunteering'),
    kind: 'VOLUNTEERING' as const,
    title: 'Demo: Begegnungsnachmittag mitgestalten',
    hoursPerWeek: 3,
    permitRequirement: 'NONE' as const,
    typicalDay: 'Den Raum vorbereiten, Gäste begrüssen und beim gemeinsamen Aufräumen helfen.',
    createdByUserId: ctx.coordinatorId,
    updatedByUserId: ctx.coordinatorId,
  }
  return {
    listings: [work, volunteering],
    applications: [
      {
        id: simId('application', 'proposal'),
        opportunityId: work.id,
        residentId: ctx.clientId,
        stage: 'INTERESTED' as const,
        createdBy: 'STAFF' as const,
        supportedByUserId: ctx.jobcoachId,
        note: 'Demovorschlag: Möchten Sie diesen Einsatz gemeinsam mit Ihrem Jobcoach besprechen?',
        stageChangedAt: ctx.now,
      },
      {
        id: simId('application', 'interest'),
        opportunityId: volunteering.id,
        residentId: ctx.clientId,
        stage: 'INTERESTED' as const,
        createdBy: 'RESIDENT' as const,
        supportedByUserId: null,
        note: 'Demobeispiel: Ich möchte beim Begegnungsnachmittag mithelfen.',
        stageChangedAt: ctx.now,
      },
    ],
  }
}

export async function simulateBoard(ctx: SimulationContext) {
  const clientId = ctx.clientPersonaResidentId
  const jobcoachId = ctx.staffByPersona.get('jobcoach')
  const coordinatorId = ctx.staffByPersona.get('freiwilligenarbeit')
  if (!clientId || !jobcoachId || !coordinatorId)
    return { written: 0, reason: 'demo personas missing' }
  const [people, staff] = await Promise.all([
    ctx.db.query.resident.findMany({
      where: and(eq(resident.id, clientId), eq(resident.isSimulated, true)),
      columns: { id: true },
    }),
    ctx.db.query.user.findMany({
      where: and(inArray(user.id, [jobcoachId, coordinatorId]), eq(user.isSimulated, true)),
      columns: { id: true },
    }),
  ])
  if (people.length !== 1 || staff.length !== 2)
    return { written: 0, reason: 'simulated parent check refused' }
  const rows = buildBoardRows({ now: ctx.now, clientId, jobcoachId, coordinatorId })
  return ctx.db.transaction(async (tx) => {
    // A deterministic id is not proof of ownership. Refuse an existing real
    // listing before onConflictDoNothing could attach demo applications to it.
    const existing = await tx.query.opportunity.findMany({
      where: inArray(
        opportunity.id,
        rows.listings.map((row) => row.id),
      ),
      columns: { isSimulated: true },
    })
    if (existing.some((row) => row.isSimulated !== true))
      return { written: 0, reason: 'listing id belongs to real data' }
    const listings = await tx
      .insert(opportunity)
      .values(rows.listings)
      .onConflictDoNothing()
      .returning({ id: opportunity.id })
    const stored = await tx.query.opportunity.findMany({
      where: inArray(
        opportunity.id,
        rows.listings.map((row) => row.id),
      ),
      columns: { isSimulated: true },
    })
    if (stored.length !== rows.listings.length || stored.some((row) => row.isSimulated !== true))
      throw new Error('Refusing to attach demo applications to another world')
    const applications = await tx
      .insert(opportunityApplication)
      .values(rows.applications)
      .onConflictDoNothing()
      .returning({ id: opportunityApplication.id })
    return {
      written: listings.length + applications.length,
      reason: 'isolated, explicitly simulated offers and applications',
    }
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
