/**
 * S4 simulation module: tandem volunteers, tandem requests and tandems in every
 * state, for SIMULATED residents only — plus the TANDEM demo persona's own
 * volunteer row and running tandem, so /freiwillig shows something.
 *
 * Directory entries and activities stay REAL and are never simulated: a client
 * could otherwise call an invented dentist or travel to an invented course.
 * The invented volunteers get no login account (no `userId`) — only the
 * persona's volunteer is linked, to the persona's simulated User.
 *
 * Idempotent: every id is deterministic (`sim-tandem-…`) and every volunteer is
 * `isSimulated = true` on the reserved `.invalid` domain, so a second run adds
 * nothing. The demo pair is the exception to «do nothing»: a later run moves
 * its next meeting and its conversation to today, whatever a visitor did.
 *
 * Row building is pure and tested in src/lib/tandem/__tests__/simulation.test.ts;
 * this file only writes.
 */
import { and, eq, inArray, isNull, ne, or } from 'drizzle-orm'
import {
  portalTourDismissal,
  resident,
  tandem,
  tandemMeeting,
  tandemMessage,
  tandemPlan,
  tandemRequest,
  tandemVolunteer,
} from '@/lib/db'
import { DEMO_PERSONAS } from '@/lib/simulation/personas'
import {
  buildPersonaTandem,
  buildSimulatedRequests,
  buildSimulatedTandems,
  buildSimulatedVolunteers,
  PERSONA_VOLUNTEER_EMAIL,
  seededRng,
  sequentialIds,
} from '@/lib/tandem/simulation'
import { simId, type SimulationContext, type SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

export const COMMUNITY_SEED = 4
export const SIMULATED_VOLUNTEER_COUNT = 8

/** Deterministic ids, one sequence per kind. */
export const communityIds = {
  volunteer: () => sequentialIds(simId('tandem-vol')),
  request: () => sequentialIds(simId('tandem-req')),
  tandem: () => sequentialIds(simId('tandem')),
  meeting: (tandemId: string) => simId('tandem-meet', tandemId),
  persona: {
    volunteer: simId('tandem-vol', 'persona'),
    request: simId('tandem-req', 'persona'),
    tandem: simId('tandem', 'persona'),
    meeting: simId('tandem-meet', 'persona'),
    plan: simId('tandem-plan', 'persona'),
  },
}

export interface CommunityPlanInput {
  residentIds: readonly string[]
  /** The resident the TANDEM persona is paired with (the client persona when there is one). */
  personaResidentId: string | null
  personaResidentName: string | null
  /** The TANDEM persona's User id, when that persona was seeded. */
  tandemPersonaUserId: string | null
  now: Date
  seed?: number
  volunteers?: number
}

/** Every row the module writes — pure, so two builds can be compared in a test. */
export function planCommunity(input: CommunityPlanInput) {
  const rng = seededRng(input.seed ?? COMMUNITY_SEED)
  const persona = DEMO_PERSONAS.find((p) => p.key === 'tandem')
  const personaTandem =
    input.tandemPersonaUserId && input.personaResidentId && persona
      ? buildPersonaTandem({
          userId: input.tandemPersonaUserId,
          name: persona.name,
          residentId: input.personaResidentId,
          shownName: (input.personaResidentName ?? 'Selam').split(/\s+/)[0],
          now: input.now,
          ids: communityIds.persona,
        })
      : null

  const volunteers = buildSimulatedVolunteers(
    input.volunteers ?? SIMULATED_VOLUNTEER_COUNT,
    rng,
    communityIds.volunteer(),
    input.now,
  )
  // One request per resident at most: the persona's client already has one.
  const pool = input.residentIds
    .filter((id) => id !== personaTandem?.request.residentId)
    .map((id) => ({ id }))
  const requests = buildSimulatedRequests(pool, rng, communityIds.request())
  const built = buildSimulatedTandems(requests, volunteers, rng, communityIds.tandem(), input.now)
  const meetings = built.meetings.map((m) => ({ ...m, id: communityIds.meeting(m.tandemId) }))

  return {
    volunteers: [
      ...volunteers.map((v) => ({ ...v, userId: null as string | null })),
      ...(personaTandem ? [personaTandem.volunteer] : []),
    ].map((v) => ({ ...v, isSimulated: true as const })),
    requests: [...built.requests, ...(personaTandem ? [personaTandem.request] : [])],
    tandems: [...built.tandems, ...(personaTandem ? [personaTandem.tandem] : [])],
    meetings: [...meetings, ...(personaTandem ? [personaTandem.meeting] : [])],
    plans: personaTandem ? [personaTandem.plan] : [],
  }
}

/** What the demo's pair has written, hours ago. The last word is unread. */
const PAIR_MESSAGES: { from: 'client' | 'volunteer'; hoursAgo: number; body: string }[] = [
  {
    from: 'volunteer',
    hoursAgo: 73,
    body: 'Hallo Selam! Danke für den schönen Spaziergang. Dein Deutsch wird jede Woche besser.',
  },
  {
    from: 'client',
    hoursAgo: 71,
    body: 'Danke! Ich habe zu Hause noch die neuen Wörter geschrieben.',
  },
  {
    from: 'client',
    hoursAgo: 71 - 1 / 30,
    body: 'Was bedeutet «Feierabend» genau?',
  },
  {
    from: 'volunteer',
    hoursAgo: 70,
    body: 'Das ist die Zeit nach der Arbeit. «Schönen Feierabend!» sagt man, wenn jemand nach Hause geht.',
  },
  { from: 'client', hoursAgo: 69, body: 'Das ist ein schönes Wort.' },
  {
    from: 'client',
    hoursAgo: 3,
    body: 'Können wir das nächste Mal das Telefonieren üben? Ich muss beim Arzt anrufen.',
  },
]

/** The demo pair's conversation; empty when that pair was not seeded. */
export function planPairMessages(
  pair: { tandemId: string; residentId: string; volunteerUserId: string } | null,
  now: Date,
) {
  if (!pair) return []
  return PAIR_MESSAGES.map(({ from, hoursAgo, body }, index) => {
    const createdAt = new Date(now.getTime() - hoursAgo * 3_600_000)
    return {
      id: simId('tandem-msg', 'persona', index),
      tandemId: pair.tandemId,
      authorResidentId: from === 'client' ? pair.residentId : null,
      authorUserId: from === 'volunteer' ? pair.volunteerUserId : null,
      body,
      // «Feierabend» is answered as an answer: the word stays in sight.
      replyToId: index === 3 ? simId('tandem-msg', 'persona', 2) : null,
      createdAt,
      readAt: index < PAIR_MESSAGES.length - 1 ? new Date(createdAt.getTime() + 20 * 60_000) : null,
    }
  })
}

/** Ids and emails of every simulated volunteer, for the seed's collision check. */
export function plannedVolunteerKeys(count = SIMULATED_VOLUNTEER_COUNT) {
  const now = new Date(0)
  const keys = buildSimulatedVolunteers(
    count,
    seededRng(COMMUNITY_SEED),
    communityIds.volunteer(),
    now,
  ).map((v) => ({ id: v.id, email: v.email }))
  return [...keys, { id: communityIds.persona.volunteer, email: PERSONA_VOLUNTEER_EMAIL }]
}

export async function simulateCommunity(
  ctx: SimulationContext,
  options: { seed?: number; volunteers?: number } = {},
): Promise<{ volunteers: number; requests: number; tandems: number }> {
  const { db, now } = ctx
  const coordinator = ctx.staffByPersona.get('freiwilligenarbeit') ?? null
  const personaResidentId = ctx.clientPersonaResidentId ?? ctx.residentIds[0] ?? null
  const [personaResident] = personaResidentId
    ? await db
        .select({ displayName: resident.displayName })
        .from(resident)
        .where(eq(resident.id, personaResidentId))
    : []

  const plan = planCommunity({
    residentIds: ctx.residentIds,
    personaResidentId,
    personaResidentName: personaResident?.displayName ?? null,
    tandemPersonaUserId: ctx.staffByPersona.get('tandem') ?? null,
    now,
    ...options,
  })

  if (plan.volunteers.length) {
    await db
      .insert(tandemVolunteer)
      .values(
        plan.volunteers.map((v) => ({
          ...v,
          vettedByUserId: v.checksDone.length ? coordinator : null,
          vettedAt: v.checksDone.length ? now : null,
        })),
      )
      .onConflictDoNothing()
    for (const { id, firstName, lastName } of plan.volunteers)
      await db
        .update(tandemVolunteer)
        .set({ firstName, lastName })
        .where(and(eq(tandemVolunteer.id, id), eq(tandemVolunteer.isSimulated, true)))
  }
  if (plan.requests.length) {
    await db.insert(tandemRequest).values(plan.requests).onConflictDoNothing()
    // A request carries the first name of the person who made it.
    const people = await db
      .select({ id: resident.id, displayName: resident.displayName })
      .from(resident)
      .where(
        inArray(
          resident.id,
          plan.requests.map((row) => row.residentId),
        ),
      )
    for (const { id, displayName } of people)
      if (displayName)
        await db
          .update(tandemRequest)
          .set({ shownName: displayName.split(/\s+/)[0] })
          .where(eq(tandemRequest.residentId, id))
  }
  if (plan.tandems.length) {
    await db
      .insert(tandem)
      .values(plan.tandems.map((t) => ({ ...t, proposedByUserId: coordinator })))
      .onConflictDoNothing()
    const pair = plan.tandems.find((t) => t.id === communityIds.persona.tandem)
    if (pair) await db.update(tandem).set(pair).where(eq(tandem.id, pair.id))
  }
  if (plan.meetings.length) {
    for (const meeting of plan.meetings)
      await db
        .insert(tandemMeeting)
        .values(meeting)
        .onConflictDoUpdate({ target: tandemMeeting.id, set: meeting })
  }
  for (const next of plan.plans) {
    // A tandem has one open meeting: one a visitor suggested makes room first.
    await db
      .update(tandemPlan)
      .set({ closedAt: now })
      .where(
        and(
          eq(tandemPlan.tandemId, next.tandemId),
          ne(tandemPlan.id, next.id),
          isNull(tandemPlan.closedAt),
        ),
      )
    const open = { ...next, confirmedAt: null, closedAt: null }
    await db
      .insert(tandemPlan)
      .values(open)
      .onConflictDoUpdate({ target: tandemPlan.id, set: open })
  }

  // Written at an afternoon already past, so nobody writes at four in the morning.
  const afternoon = new Date(now)
  afternoon.setUTCHours(16, 40, 0, 0)
  if (afternoon > now) afternoon.setUTCDate(afternoon.getUTCDate() - 1)
  const tandemPersonaUserId = ctx.staffByPersona.get('tandem')
  const messages = planPairMessages(
    tandemPersonaUserId && personaResidentId
      ? {
          tandemId: communityIds.persona.tandem,
          residentId: personaResidentId,
          volunteerUserId: tandemPersonaUserId,
        }
      : null,
    afternoon,
  )
  for (const message of messages)
    await db
      .insert(tandemMessage)
      .values(message)
      .onConflictDoUpdate({ target: tandemMessage.id, set: message })

  return {
    volunteers: plan.volunteers.length,
    requests: plan.requests.length,
    tandems: plan.tandems.length,
  }
}

/**
 * `--reset` for S4, children first. Tandems and requests cascade from the
 * resident, but a simulated VOLUNTEER would survive its persona user
 * (`TandemVolunteer.userId` is `set null`), so volunteers go explicitly.
 */
export function communityResetSteps(db: SimulationDb): ResetStep[] {
  const sim = simulatedParents(db)
  const simVolunteers = db
    .select({ id: tandemVolunteer.id })
    .from(tandemVolunteer)
    .where(eq(tandemVolunteer.isSimulated, true))
  const simTandems = db
    .select({ id: tandem.id })
    .from(tandem)
    .where(
      or(inArray(tandem.residentId, sim.residents), inArray(tandem.volunteerId, simVolunteers)),
    )
  return [
    {
      label: 'tandem meetings',
      query: db.delete(tandemMeeting).where(inArray(tandemMeeting.tandemId, simTandems)),
    },
    {
      label: 'tandem messages',
      query: db.delete(tandemMessage).where(inArray(tandemMessage.tandemId, simTandems)),
    },
    {
      label: 'tandems',
      query: db
        .delete(tandem)
        .where(
          or(inArray(tandem.residentId, sim.residents), inArray(tandem.volunteerId, simVolunteers)),
        ),
    },
    {
      label: 'tandem requests',
      query: db.delete(tandemRequest).where(inArray(tandemRequest.residentId, sim.residents)),
    },
    {
      label: 'tandem volunteers',
      query: db.delete(tandemVolunteer).where(eq(tandemVolunteer.isSimulated, true)),
    },
    {
      label: 'portal tour dismissals',
      query: db
        .delete(portalTourDismissal)
        .where(inArray(portalTourDismissal.residentId, sim.residents)),
    },
  ]
}
