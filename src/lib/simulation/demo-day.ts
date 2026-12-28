/**
 * The demo as it is TODAY: a visit this afternoon, a repair under way, a survey
 * people have answered, a handful of tandems that need somebody.
 *
 * A demo filled once grows old: visits lie in the past and proposals pile up
 * until every list says the same thing. This puts it right once a day, at the
 * first demo sign-in, and at the end of the seed.
 *
 * Writes ONLY rows of the invented world: every parent is looked up through
 * `isSimulated = true`.
 */
import { and, asc, desc, eq, inArray, lt, ne } from 'drizzle-orm'
import {
  appointment,
  auditLog,
  clientHealthContact,
  clientInsurance,
  clientPermit,
  eventRsvp,
  houseEvent,
  housingUnit,
  inspection,
  inspectionFinding,
  maintenanceRequest,
  moveInChecklistItem,
  placement,
  resident,
  staffUnit,
  survey,
  surveyInvitation,
  surveyResponse,
  tandem,
  tandemMeeting,
  tandemRequest,
  tandemVolunteer,
  transferRequest,
  user,
  type db as appDb,
} from '@/lib/db'
import { surveyTemplate, SURVEY_MIN_RESPONSES } from '@/lib/config/survey-templates'
import { newInspectionValues } from '@/lib/housing-ops/inspections'
import { inventAnswers, seededRandom } from '@/lib/housing-ops/simulation'
import { agree, isoDay } from '@/lib/tandem/lifecycle'
import { startOfZurichDay } from '@/lib/utils/local-time'
import { personaByKey, personaCode } from './personas'

type Db = typeof appDb
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const DAY_MS = 24 * 60 * 60 * 1000
const WEEK_MS = 7 * DAY_MS

/** The visit the inspector walks through, in the client persona's own home. */
export const TODAYS_VISIT = 'sim-insp-today'
/** One the client can still answer, and one from before with its results. */
const SURVEYS = [
  { id: 'sim-survey-home', suffix: '', openedDaysAgo: 9, closedDaysAgo: null },
  { id: 'sim-survey-last', suffix: ' (letzte Runde)', openedDaysAgo: 100, closedDaysAgo: 80 },
] as const
const SURVEY_ANSWERS = 14
const SURVEY_INVITED = 20
/** Enough to show the work, few enough that other work stays in sight. */
const OPEN_PROPOSALS = 3
const OPEN_WISHES = 3
/** After this long, the newest home is no longer new. */
const NEW_HOME_DAYS = 10
/** The tandem of the TANDEM persona keeps its own story. */
const PERSONA_TANDEM = 'sim-tandem-persona'

/** The visit lies ahead: once its hour has passed, the day is written anew. */
export async function demoDayIsFresh(db: Db, now: Date): Promise<boolean> {
  const visit = await db.query.inspection.findFirst({
    where: eq(inspection.id, TODAYS_VISIT),
    columns: { scheduledFor: true },
  })
  return visit?.scheduledFor != null && visit.scheduledFor > now
}

export async function writeDemoDay(db: Db, now: Date): Promise<void> {
  const people = await db.query.user.findMany({
    where: eq(user.isSimulated, true),
    columns: { id: true, code: true, siteAccess: true },
  })
  const persona = (key: string) => {
    const known = personaByKey(key)
    return known && people.find((row) => row.code === personaCode(known))?.id
  }
  const known = personaByKey('klient')
  const client = known
    ? await db.query.resident.findFirst({
        where: and(eq(resident.code, personaCode(known)), eq(resident.isSimulated, true)),
        columns: { id: true },
        with: {
          placements: {
            where: eq(placement.status, 'ACTIVE'),
            columns: { housingUnitId: true },
          },
        },
      })
    : undefined
  const home = client?.placements[0]?.housingUnitId
  const units = await db.query.housingUnit.findMany({
    where: eq(housingUnit.isSimulated, true),
    columns: { id: true },
  })
  const unitIds = units.map((unit) => unit.id)

  await db.transaction(async (tx) => {
    // A demo colleague's site is the whole invented world, new flats included.
    const seats = people
      .filter((row) => row.siteAccess === 'ASSIGNED_UNITS')
      .flatMap(({ id }) => unitIds.map((housingUnitId) => ({ staffId: id, housingUnitId })))
    if (seats.length > 0) await tx.insert(staffUnit).values(seats).onConflictDoNothing()

    if (client && home && unitIds.includes(home)) {
      await writeVisits(tx, {
        now,
        home,
        unitIds,
        inspectorId: persona('inspektion') ?? null,
        managerId: persona('liegenschaften') ?? null,
      })
      await writeOwnReports(tx, { now, home, clientId: client.id })
      const authorId = persona('betreuung')
      await writeAppointments(tx, {
        now,
        clientId: client.id,
        staff: { HOUSING: authorId, SOCIAL: persona('sozialarbeit') },
      })
      await writeOwnFacts(tx, { now, clientId: client.id, reviewerId: persona('sozialarbeit') })
      if (authorId)
        for (const round of SURVEYS)
          await writeSurvey(tx, { now, authorId, clientId: client.id, round })
    }
    await writeHomes(tx, { now, clientId: client?.id })
    await writeRecords(tx, {
      now,
      careId: persona('betreuung'),
      homesId: persona('liegenschaften'),
    })
    await writeTandems(tx, now)
  })
}

/** This afternoon's visit, open; and booked visits that lie behind us move on by weeks. */
async function writeVisits(
  db: Tx,
  {
    now,
    home,
    unitIds,
    inspectorId,
    managerId,
  }: {
    now: Date
    home: string
    unitIds: string[]
    inspectorId: string | null
    managerId: string | null
  },
) {
  const today = startOfZurichDay(now)
  const missed = await db.query.inspection.findMany({
    where: and(
      inArray(inspection.housingUnitId, unitIds),
      eq(inspection.status, 'SCHEDULED'),
      lt(inspection.scheduledFor, today),
    ),
    columns: { id: true, scheduledFor: true, scheduledUntil: true },
  })
  for (const { id, scheduledFor, scheduledUntil } of missed) {
    if (id === TODAYS_VISIT || !scheduledFor || !scheduledUntil) continue
    const weeks = Math.ceil((today.getTime() - scheduledFor.getTime()) / WEEK_MS)
    await db
      .update(inspection)
      .set({
        scheduledFor: new Date(scheduledFor.getTime() + weeks * WEEK_MS),
        scheduledUntil: new Date(scheduledUntil.getTime() + weeks * WEEK_MS),
      })
      .where(eq(inspection.id, id))
  }

  const afternoon = new Date(today.getTime() + 14 * 60 * 60 * 1000)
  const from = afternoon > now ? afternoon : new Date(afternoon.getTime() + DAY_MS)
  const announced = new Date(today.getTime() - 7 * DAY_MS)
  const visit = {
    ...newInspectionValues({
      kind: 'PERIODIC_GENERAL',
      housingUnitId: home,
      createdById: managerId,
    }),
    status: 'SCHEDULED' as const,
    inspectorId,
    scheduledFor: from,
    scheduledUntil: new Date(from.getTime() + 60 * 60 * 1000),
    scheduledById: managerId,
    scheduledAt: announced,
    residentsNotifiedAt: announced,
    answers: null,
    summary: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
  }
  // What a visitor noted yesterday goes; a repair it opened stays, as it would.
  await db.delete(inspectionFinding).where(eq(inspectionFinding.inspectionId, TODAYS_VISIT))
  await db
    .insert(inspection)
    .values({ id: TODAYS_VISIT, ...visit })
    .onConflictDoUpdate({ target: inspection.id, set: visit })
}

/** What the client persona reported: one under way, one done. */
async function writeOwnReports(
  db: Tx,
  { now, home, clientId }: { now: Date; home: string; clientId: string },
) {
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS)
  const reports = [
    {
      id: 'sim-report-window',
      category: 'STRUCTURAL' as const,
      title: 'Fenster in der Küche schliesst nicht',
      description: 'Das Fenster in der Küche schliesst nicht richtig. Es ist kalt.',
      location: 'Küche',
      createdAt: ago(4),
      status: 'IN_PROGRESS' as const,
      assignedTo: 'Hausdienst',
      assignedAt: ago(3),
      startedAt: ago(1),
      completedAt: null,
      resolution: null,
    },
    {
      id: 'sim-report-lamp',
      category: 'ELECTRICAL' as const,
      title: 'Lampe im Gang geht nicht',
      description: 'Die Lampe im Gang geht nicht mehr an.',
      location: 'Gang',
      createdAt: ago(20),
      status: 'COMPLETED' as const,
      assignedTo: 'Hausdienst',
      assignedAt: ago(19),
      startedAt: ago(17),
      completedAt: ago(17),
      resolution: 'Lampe ersetzt.',
    },
  ]
  for (const { id, ...report } of reports) {
    const values = { ...report, housingUnitId: home, reportedById: clientId }
    await db
      .insert(maintenanceRequest)
      .values({ id, ...values })
      .onConflictDoUpdate({ target: maintenanceRequest.id, set: values })
  }
}

/** What the client persona keeps about themselves. The names are plainly invented. */
async function writeOwnFacts(
  db: Tx,
  { now, clientId, reviewerId }: { now: Date; clientId: string; reviewerId: string | undefined },
) {
  const seen = {
    residentId: clientId,
    status: 'CONFIRMED' as const,
    reviewedBy: reviewerId ?? null,
    reviewedAt: new Date(now.getTime() - 20 * DAY_MS),
  }
  await db
    .insert(clientInsurance)
    .values({
      id: 'sim-insurance-own',
      ...seen,
      insurerName: 'Krankenkasse Muster (erfunden)',
      validUntil: new Date(now.getTime() + 300 * DAY_MS),
    })
    .onConflictDoNothing()
  await db
    .insert(clientHealthContact)
    .values({
      id: 'sim-health-own',
      ...seen,
      name: 'Praxis Muster (erfunden)',
      profession: 'Hausarztpraxis',
    })
    .onConflictDoNothing()
}

/** A few entries in the change log, by invented colleagues about invented people. */
async function writeRecords(
  db: Tx,
  { now, careId, homesId }: { now: Date; careId: string | undefined; homesId: string | undefined },
) {
  const [newest] = await db
    .select({ id: placement.id, residentId: placement.residentId, unitId: placement.housingUnitId })
    .from(placement)
    .innerJoin(resident, eq(resident.id, placement.residentId))
    .where(and(eq(resident.isSimulated, true), eq(placement.status, 'ACTIVE')))
    .orderBy(desc(placement.startDate), asc(placement.id))
    .limit(1)
  if (!newest || !careId || !homesId) return
  const rows = [
    { entity: 'PLACEMENT', entityId: newest.id, action: 'CREATE', userId: homesId, hoursAgo: 75 },
    {
      entity: 'RESIDENT',
      entityId: newest.residentId,
      action: 'UPDATE',
      userId: careId,
      hoursAgo: 50,
    },
    {
      entity: 'HOUSING_UNIT',
      entityId: newest.unitId,
      action: 'UPDATE',
      userId: homesId,
      hoursAgo: 26,
    },
  ]
  for (const [index, { hoursAgo, ...row }] of rows.entries()) {
    const values = { ...row, createdAt: new Date(now.getTime() - hoursAgo * 60 * 60 * 1000) }
    await db
      .insert(auditLog)
      .values({ id: `sim-record-${index + 1}`, ...values })
      .onConflictDoUpdate({ target: auditLog.id, set: values })
  }
}

/** What the client persona has agreed on with the team, and a permit with a date. */
async function writeAppointments(
  db: Tx,
  {
    now,
    clientId,
    staff,
  }: {
    now: Date
    clientId: string
    staff: { HOUSING: string | undefined; SOCIAL: string | undefined }
  },
) {
  const meetings = [
    { domain: 'HOUSING', title: 'Gespräch: Wie geht es in der Wohnung?', days: 2, hour: 10 },
    { domain: 'SOCIAL', title: 'Unterlagen zusammen durchgehen', days: 5, hour: 9 },
  ] as const
  for (const { domain, title, days, hour } of meetings) {
    const staffId = staff[domain]
    if (!staffId) continue
    const startsAt = new Date(
      startOfZurichDay(now).getTime() + days * DAY_MS + hour * 60 * 60 * 1000,
    )
    // Nobody meets at the weekend.
    while ([0, 6].includes(startsAt.getUTCDay())) startsAt.setUTCDate(startsAt.getUTCDate() + 1)
    const values = {
      residentId: clientId,
      staffId,
      domain,
      title,
      startsAt,
      location: 'Büro',
      status: 'SCHEDULED' as const,
    }
    await db
      .insert(appointment)
      .values({ id: `sim-appointment-own-${domain}`, ...values })
      .onConflictDoUpdate({ target: appointment.id, set: values })
  }
  // Entered by the client, not yet looked at: that is the team's step.
  await db
    .update(clientPermit)
    .set({
      type: 'F',
      validUntil: new Date(now.getTime() + 200 * DAY_MS),
      status: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      staffNote: null,
    })
    .where(eq(clientPermit.residentId, clientId))
}

/** An open survey with answers enough to read, and one the client can still answer. */
async function writeSurvey(
  db: Tx,
  {
    now,
    authorId,
    clientId,
    round,
  }: { now: Date; authorId: string; clientId: string; round: (typeof SURVEYS)[number] },
) {
  const template = surveyTemplate('leben-in-der-wohnung')
  if (!template) return
  const openedAt = new Date(now.getTime() - round.openedDaysAgo * DAY_MS)
  const closedAt =
    round.closedDaysAgo === null ? null : new Date(now.getTime() - round.closedDaysAgo * DAY_MS)
  const values = {
    templateId: template.id,
    title: `${template.title.de}${round.suffix}`,
    intro: template.intro.de,
    questions: template.questions,
    status: closedAt ? ('CLOSED' as const) : ('OPEN' as const),
    minResponses: SURVEY_MIN_RESPONSES.default,
    createdByUserId: authorId,
    createdAt: openedAt,
    openedAt,
    closedAt,
  }
  await db
    .insert(survey)
    .values({ id: round.id, ...values })
    .onConflictDoUpdate({ target: survey.id, set: values })

  const others = await db.query.resident.findMany({
    where: and(eq(resident.isSimulated, true), eq(resident.status, 'PLACED')),
    columns: { id: true },
    orderBy: [asc(resident.id)],
    limit: SURVEY_INVITED,
  })
  const invited = [clientId, ...others.map((row) => row.id).filter((id) => id !== clientId)]
  await db
    .insert(surveyInvitation)
    .values(
      invited.map((residentId, index) => ({
        id: `${round.id}-invite-${residentId}`,
        surveyId: round.id,
        residentId,
        invitedAt: openedAt,
        // The client persona has not answered yet: that is theirs to try.
        answered: index > 0 && index <= SURVEY_ANSWERS,
      })),
    )
    .onConflictDoUpdate({
      target: [surveyInvitation.surveyId, surveyInvitation.residentId],
      set: { invitedAt: openedAt },
    })
  await db
    .update(surveyInvitation)
    .set({ answered: false })
    .where(and(eq(surveyInvitation.surveyId, round.id), eq(surveyInvitation.residentId, clientId)))
  const rand = seededRandom(round.openedDaysAgo)
  await db
    .insert(surveyResponse)
    .values(
      Array.from({ length: SURVEY_ANSWERS }, (_, index) => ({
        id: `${round.id}-answer-${index}`,
        surveyId: round.id,
        answers: inventAnswers(template.questions, rand, 0),
        submittedOn: isoDay(new Date(openedAt.getTime() + (index % 7) * DAY_MS)),
      })),
    )
    .onConflictDoNothing()
}

/** Somebody has just moved in, somebody would like to move, and every house has something ahead. */
async function writeHomes(db: Tx, { now, clientId }: { now: Date; clientId?: string }) {
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS)
  const simResidents = db
    .select({ id: resident.id })
    .from(resident)
    .where(eq(resident.isSimulated, true))
  const [newest] = await db.query.placement.findMany({
    where: and(
      eq(placement.status, 'ACTIVE'),
      inArray(placement.residentId, simResidents),
      clientId ? ne(placement.residentId, clientId) : undefined,
    ),
    columns: { id: true, startDate: true },
    orderBy: [desc(placement.startDate), asc(placement.id)],
    limit: 1,
  })
  if (newest) {
    if (newest.startDate < ago(NEW_HOME_DAYS))
      await db
        .update(placement)
        .set({ startDate: ago(3) })
        .where(eq(placement.id, newest.id))
    // The key is still to be handed over.
    await db
      .delete(moveInChecklistItem)
      .where(
        and(eq(moveInChecklistItem.placementId, newest.id), eq(moveInChecklistItem.item, 'keys')),
      )
  }

  const moves = await db.query.transferRequest.findMany({
    where: inArray(transferRequest.residentId, simResidents),
    columns: { id: true, status: true },
    orderBy: [asc(transferRequest.id)],
  })
  if (moves[0] && !moves.some((row) => row.status === 'PENDING'))
    await db
      .update(transferRequest)
      .set({ status: 'PENDING', staffNotes: null, reviewedBy: null, createdAt: ago(2) })
      .where(eq(transferRequest.id, moves[0].id))

  const events = await db
    .select({
      id: houseEvent.id,
      unitId: houseEvent.housingUnitId,
      startsAt: houseEvent.startsAt,
    })
    .from(houseEvent)
    .innerJoin(housingUnit, eq(housingUnit.id, houseEvent.housingUnitId))
    .where(and(eq(housingUnit.isSimulated, true), eq(houseEvent.status, 'PUBLISHED')))
    .orderBy(desc(houseEvent.startsAt))
  const latest = new Map<string, (typeof events)[number]>()
  for (const event of events) if (!latest.has(event.unitId)) latest.set(event.unitId, event)
  for (const { id, startsAt } of latest.values()) {
    if (startsAt > now) continue
    const weeks = Math.floor((now.getTime() - startsAt.getTime()) / WEEK_MS) + 1
    await db
      .update(houseEvent)
      .set({ startsAt: new Date(startsAt.getTime() + weeks * WEEK_MS), endsAt: null })
      .where(eq(houseEvent.id, id))
  }
  // The client persona has not answered what lies ahead: that is theirs to try.
  if (clientId && latest.size > 0)
    await db.delete(eventRsvp).where(
      and(
        eq(eventRsvp.residentId, clientId),
        inArray(
          eventRsvp.eventId,
          [...latest.values()].map(({ id }) => id),
        ),
      ),
    )
}

/** Three proposals and three wishes wait for somebody; everybody else is settled. */
async function writeTandems(db: Tx, now: Date) {
  const simResidents = db
    .select({ id: resident.id })
    .from(resident)
    .where(eq(resident.isSimulated, true))
  const simVolunteers = db
    .select({ id: tandemVolunteer.id })
    .from(tandemVolunteer)
    .where(eq(tandemVolunteer.isSimulated, true))
  const pairs = (
    await db.query.tandem.findMany({
      where: and(
        inArray(tandem.residentId, simResidents),
        inArray(tandem.volunteerId, simVolunteers),
      ),
      orderBy: [asc(tandem.id)],
    })
  ).filter((pair) => pair.id !== PERSONA_TANDEM)
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS)

  const proposed = pairs.filter((pair) => pair.status === 'PROPOSED')
  for (const [index, pair] of proposed.entries()) {
    if (index < OPEN_PROPOSALS) {
      await db
        .update(tandem)
        .set({ createdAt: ago(9 - index * 3) })
        .where(eq(tandem.id, pair.id))
      continue
    }
    const started = ago(30)
    const half = agree(pair, 'VOLUNTEER', started)
    const running = half?.status === 'PROPOSED' ? agree(half, 'CLIENT', started) : half
    if (!running) continue
    const { status, clientAgreedAt, volunteerAgreedAt, startsOn, reviewOn } = running
    await db
      .update(tandem)
      .set({ status, clientAgreedAt, volunteerAgreedAt, startsOn, reviewOn })
      .where(eq(tandem.id, pair.id))
    await db
      .update(tandemRequest)
      .set({ status: 'PAIRED' })
      .where(eq(tandemRequest.id, pair.requestId))
    pair.status = status
  }

  // Running pairs met lately, so only what stands still asks for somebody.
  for (const [index, pair] of pairs.filter((row) => row.status === 'ACTIVE').entries()) {
    const metOn = isoDay(ago(2 + ((index * 5) % 20)))
    await db
      .insert(tandemMeeting)
      .values({
        id: `sim-tandem-lately-${pair.id}`,
        tandemId: pair.id,
        metOn,
        note: 'Getroffen, Deutsch geübt.',
        loggedBy: 'VOLUNTEER',
      })
      .onConflictDoUpdate({ target: tandemMeeting.id, set: { metOn } })
  }

  const wishes = await db.query.tandemRequest.findMany({
    where: and(eq(tandemRequest.status, 'OPEN'), inArray(tandemRequest.residentId, simResidents)),
    columns: { id: true },
    orderBy: [asc(tandemRequest.id)],
  })
  const waiting = wishes.filter(
    ({ id }) => !pairs.some((pair) => pair.requestId === id && pair.status === 'PROPOSED'),
  )
  for (const [index, { id }] of waiting.entries())
    await db
      .update(tandemRequest)
      .set(index < OPEN_WISHES ? { createdAt: ago(1 + index) } : { status: 'WITHDRAWN' })
      .where(eq(tandemRequest.id, id))
}
