/**
 * Prepares the work of one step, from what is on file.
 *
 * Every caller passes the signed-in colleague, and every answer is null unless
 * they may do exactly this: the same permission, desk, site and world as the
 * page where the step is done by hand. The server action prepares again before
 * it acts, so an id made up in a browser opens nothing.
 */
import { and, desc, eq, gt, isNotNull, notInArray } from 'drizzle-orm'
import { mayUseAiOnDrafts } from '@/lib/ai/drafts'
import type { getCurrentUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { staffCareerAccess } from '@/lib/career/access'
import { loadCareerProfile } from '@/lib/career/data'
import { expiringQueue } from '@/lib/client-facts/renewals'
import { canWriteCareDomain } from '@/lib/config/care'
import { careerProfileHasContent } from '@/lib/config/career'
import { GOALS } from '@/lib/config/goals'
import { defaultDesk, parseMessageDesk, type MessageDesk } from '@/lib/config/message-desks'
import { isWorkKind } from '@/lib/config/opportunities'
import { getApplication, openPlacesFor } from '@/lib/data/opportunities'
import {
  clientGoal,
  clientInsurance,
  clientPermit,
  db,
  incident,
  maintenanceRequest,
  message,
  messageThread,
  placement,
  resident,
  type Opportunity,
} from '@/lib/db'
import { answerableOpportunityKinds } from '@/lib/inbox/waiting'
import { isAwaitingAnswer } from '@/lib/jobcoach/queue'
import { findMessageResident } from '@/lib/messaging/queries'
import { loadMySteps } from '@/lib/next/load'
import { stepsAtRest } from '@/lib/next/put-off'
import { stageChangeRefusal } from '@/lib/opportunities/pipeline'
import { unitIdInWorld } from '@/lib/simulation/world'
import { residentName } from '@/lib/utils/resident-name'
import { applicationMail, followUpMail, repairMail } from './mails'
import { clientMessage, type ClientMessageId, type MessageValues } from './messages'
import { wishesOf } from '@/lib/match/jobs'
import { suggestPlaces, type OpenPlace } from './places'
import { preparedStep, sameWork, type Prepared, type PreparedStep } from './types'

export type PreparingStaff = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>

/** What the server does once the colleague has said yes. */
export type PreparedEffect =
  | { kind: 'claim'; applicationId: string }
  | { kind: 'applied'; applicationId: string }
  | { kind: 'take'; goalId: string }
  /** Asked; the step comes back in a week unless something happens. */
  | { kind: 'asked' }
  | { kind: 'answered' }

export interface PreparedWork {
  prepared: Prepared
  effect: PreparedEffect
  /** Where a message goes; null for mail and places. */
  thread: { residentId: string; desk: MessageDesk } | null
}

export async function prepareStep(
  staff: PreparingStaff,
  stepId: string,
): Promise<PreparedWork | null> {
  const step = preparedStep(stepId)
  if (!step) return null
  const { kind, subject } = step
  if (kind === 'request' || kind === 'clientMoves' || kind === 'quiet') {
    return prepareApplication(staff, subject, stepId)
  }
  if (kind === 'repair') return prepareRepair(staff, subject, stepId)
  // Everything else exists only while it is on this colleague's own list.
  if (!(await onOwnList(kind, subject, stepId))) return null

  if (kind === 'caseload') return preparePlaces(staff, subject, stepId)
  if (kind === 'goals') return prepareGoal(staff, subject, stepId)
  if (kind === 'checkIn') return prepareCheckIn(staff, subject, stepId)
  if (kind === 'followUp') return prepareFollowUp(staff, subject, stepId)
  if (kind === 'renewal') return prepareRenewal(staff, subject, stepId)
  return prepareAnswer(staff, subject, stepId)
}

/**
 * Whether a step is on the signed-in colleague's list. The list holds the
 * longest waits, so a step further back is looked up through its person.
 */
async function onOwnList(kind: PreparedStep, subject: string, stepId: string): Promise<boolean> {
  const holds = (mine: Awaited<ReturnType<typeof loadMySteps>>) =>
    mine !== null && [...mine.due, ...mine.later].some((row) => row.id === stepId)
  if (holds(await loadMySteps(null))) return true
  const about = await personOfStep(kind, subject)
  return about !== null && holds(await loadMySteps(about))
}

/** Whom a step is about. */
async function personOfStep(kind: PreparedStep, subject: string): Promise<string | null> {
  const columns = { residentId: true } as const
  const row =
    kind === 'caseload'
      ? { residentId: subject }
      : kind === 'goals'
        ? await db.query.clientGoal.findFirst({ where: eq(clientGoal.id, subject), columns })
        : kind === 'checkIn'
          ? await db.query.placement.findFirst({ where: eq(placement.id, subject), columns })
          : kind === 'message'
            ? await db.query.messageThread.findFirst({
                where: eq(messageThread.id, subject),
                columns,
              })
            : kind === 'followUp'
              ? await personOfIncident(subject)
              : kind === 'renewal'
                ? ((await db.query.clientPermit.findFirst({
                    where: eq(clientPermit.id, subject),
                    columns,
                  })) ??
                  (await db.query.clientInsurance.findFirst({
                    where: eq(clientInsurance.id, subject),
                    columns,
                  })))
                : undefined
  return row?.residentId ?? null
}

async function personOfIncident(incidentId: string) {
  const row = await db.query.incident.findFirst({
    where: eq(incident.id, incidentId),
    columns: { subjectId: true },
  })
  return row?.subjectId ? { residentId: row.subjectId } : undefined
}

/**
 * The same for the page of the thing itself, where it may have been done
 * already: nothing while the step rests, or two people get the same message.
 */
export async function prepareForPage(
  staff: PreparingStaff,
  stepId: string,
): Promise<Prepared | null> {
  const resting = await stepsAtRest(staff.id)
  if (sameWork(stepId).some((id) => resting.has(id))) return null
  return (await prepareStep(staff, stepId))?.prepared ?? null
}

/** For a page with many applications: whatever is ready, by application. */
export async function prepareApplications(
  staff: PreparingStaff,
  applicationIds: readonly string[],
): Promise<ReadonlyMap<string, Prepared>> {
  const ready = await Promise.all(
    applicationIds.map(async (id) => [id, await prepareForPage(staff, `quiet:${id}`)] as const),
  )
  return new Map(ready.flatMap(([id, work]) => (work ? [[id, work] as const] : [])))
}

/** The next letter or message of one application, wherever it stands. */
export async function prepareApplication(
  staff: PreparingStaff,
  applicationId: string,
  stepId = `quiet:${applicationId}`,
): Promise<PreparedWork | null> {
  if (!hasPermission(staff, 'opportunities:write')) return null
  const application = await getApplication(applicationId, staff)
  if (!application) return null
  const listing = application.opportunity as unknown as Opportunity
  if (!answerableOpportunityKinds(staff).includes(listing.kind)) return null

  const { stage, createdBy, residentAnswer, residentId } = application
  const title = { title: listing.title }
  const write = (id: ClientMessageId, effect: PreparedEffect, also: string | null = null) =>
    prepareMessage(staff, residentId, { stepId, id, effect, also, values: () => title })

  if (isAwaitingAnswer(application)) {
    return write('request', { kind: 'claim', applicationId }, 'Sie übernehmen damit die Anfrage.')
  }
  if (stage === 'INTERVIEW') return write('interview', { kind: 'asked' })
  if (stage === 'ACCEPTED') return write('start', { kind: 'asked' })
  if (stage === 'STARTED') return write('settling', { kind: 'asked' })
  if (stage === 'INTERESTED' && createdBy === 'STAFF' && residentAnswer === null) {
    return write('proposal', { kind: 'asked' })
  }

  const name = residentName(application.resident)
  const mail = {
    kind: 'mail' as const,
    stepId,
    toName: listing.contactName ?? listing.organisation,
    about: name,
    to: listing.contactEmail,
    ai: await mayUseAiOnDrafts(staff),
  }
  if (stage === 'APPLIED') {
    return {
      prepared: {
        ...mail,
        ...followUpMail({ name, sender: staff.name, since: application.stageChangedAt, listing }),
        cvHref: null,
        sentLabel: 'Ist verschickt',
      },
      effect: { kind: 'asked' },
      thread: null,
    }
  }
  if (
    stage !== 'INTERESTED' ||
    residentAnswer === 'DECLINED' ||
    stageChangeRefusal(listing.status, stage, 'APPLIED') !== null
  ) {
    return null
  }

  const isWork = isWorkKind(listing.kind)
  const { profile, exists } = await loadCareerProfile(residentId)
  const access = staffCareerAccess(staff, profile)
  const withCv = isWork && exists && access.cvFiles && careerProfileHasContent(profile)
  return {
    prepared: {
      ...mail,
      ...applicationMail({
        name,
        sender: staff.name,
        listing,
        isWork,
        profile: exists && access.profile ? profile : null,
        withCv,
      }),
      cvHref: withCv ? `/api/residents/${residentId}/cv?format=pdf&lang=de` : null,
      sentLabel: 'Ist verschickt',
    },
    effect: { kind: 'applied', applicationId },
    thread: null,
  }
}

/** Open places that meet what this person said they want. */
export async function suggestionsFor(
  staff: PreparingStaff,
  residentId: string,
  open?: readonly OpenPlace[],
  limit?: number,
) {
  if (!hasPermission(staff, 'opportunities:write')) return []
  const { profile, exists } = await loadCareerProfile(residentId)
  if (!exists || !staffCareerAccess(staff, profile).profile) return []
  const places = open ?? (await openPlacesFor(residentId, answerableOpportunityKinds(staff), staff))
  return suggestPlaces(places, wishesOf(profile), limit)
}

async function preparePlaces(
  staff: PreparingStaff,
  residentId: string,
  stepId: string,
): Promise<PreparedWork | null> {
  const [person, places] = await Promise.all([
    db.query.resident.findFirst({
      where: eq(resident.id, residentId),
      columns: { code: true, displayName: true },
    }),
    suggestionsFor(staff, residentId),
  ])
  if (!person || places.length === 0) return null
  return {
    prepared: { kind: 'places', stepId, residentId, to: residentName(person), places },
    effect: { kind: 'answered' },
    thread: null,
  }
}

async function prepareGoal(staff: PreparingStaff, goalId: string, stepId: string) {
  const row = await db.query.clientGoal.findFirst({
    where: eq(clientGoal.id, goalId),
    columns: { residentId: true, goal: true },
  })
  if (!row || !canWriteCareDomain(staff, GOALS[row.goal].seat)) return null
  return prepareMessage(staff, row.residentId, {
    stepId,
    id: 'goal',
    effect: { kind: 'take', goalId },
    also: 'Sie übernehmen damit dieses Ziel.',
    values: (t) => ({ goal: t(GOALS[row.goal].labelKey) }),
  })
}

async function prepareCheckIn(staff: PreparingStaff, placementId: string, stepId: string) {
  const row = await db.query.placement.findFirst({
    where: eq(placement.id, placementId),
    columns: { residentId: true },
  })
  if (!row) return null
  return prepareMessage(staff, row.residentId, {
    stepId,
    id: 'checkIn',
    effect: { kind: 'asked' },
  })
}

/** Asks how it has been since. What happened is not in it: a phone is easily read over a shoulder. */
async function prepareFollowUp(staff: PreparingStaff, incidentId: string, stepId: string) {
  const person = await personOfIncident(incidentId)
  if (!person) return null
  return prepareMessage(staff, person.residentId, {
    stepId,
    id: 'followUp',
    effect: { kind: 'asked' },
  })
}

async function prepareRenewal(staff: PreparingStaff, factId: string, stepId: string) {
  const [fact] = (await expiringQueue(new Date(), staff, { id: factId })).rows
  // After the day itself «gültig bis» would be the wrong thing to write.
  if (!fact || fact.daysLeft < 0) return null
  return prepareMessage(staff, fact.resident.id, {
    stepId,
    id: fact.kind === 'PERMIT' ? 'permit' : 'insurance',
    effect: { kind: 'asked' },
    values: (_t, intlTag) => ({
      what: fact.label,
      date: fact.validUntil.toLocaleDateString(intlTag, { timeZone: 'UTC' }),
    }),
  })
}

async function prepareRepair(
  staff: PreparingStaff,
  requestId: string,
  stepId: string,
): Promise<PreparedWork | null> {
  if (!hasPermission(staff, 'maintenance:write')) return null
  const row = await db.query.maintenanceRequest.findFirst({
    where: and(
      eq(maintenanceRequest.id, requestId),
      notInArray(maintenanceRequest.status, ['COMPLETED', 'CANCELLED']),
      unitIdInWorld(staff, maintenanceRequest.housingUnitId),
    ),
    columns: { title: true, description: true, location: true, createdAt: true, assignedTo: true },
    with: { housingUnit: { columns: { address: true } } },
  })
  if (!row) return null
  return {
    prepared: {
      kind: 'mail',
      stepId,
      toName: row.assignedTo ?? 'die Reparaturfirma',
      about: '',
      to: null,
      ...repairMail({
        sender: staff.name,
        title: row.title,
        description: row.description,
        address: row.housingUnit.address,
        location: row.location,
        since: row.createdAt,
      }),
      cvHref: null,
      sentLabel: 'Ist verschickt',
      // It names an address, and there is nothing in it to word more kindly.
      ai: false,
    },
    effect: { kind: 'asked' },
    thread: null,
  }
}

/** An answer: what they wrote, and an empty sheet beside it. */
async function prepareAnswer(
  staff: PreparingStaff,
  threadId: string,
  stepId: string,
): Promise<PreparedWork | null> {
  const thread = await db.query.messageThread.findFirst({
    where: eq(messageThread.id, threadId),
    columns: { residentId: true, desk: true },
  })
  const desk = parseMessageDesk(thread?.desk)
  if (!thread || !desk) return null
  const person = await findMessageResident(thread.residentId, desk, staff)
  if (!person) return null

  const own = await db.query.message.findFirst({
    where: and(eq(message.threadId, threadId), isNotNull(message.authorUserId)),
    columns: { createdAt: true },
    orderBy: [desc(message.createdAt)],
  })
  const asked = await db.query.message.findMany({
    where: and(
      eq(message.threadId, threadId),
      isNotNull(message.authorResidentId),
      own ? gt(message.createdAt, own.createdAt) : undefined,
    ),
    columns: { body: true },
    orderBy: [desc(message.createdAt)],
    limit: 3,
  })
  return {
    prepared: {
      kind: 'message',
      stepId,
      to: residentName(person),
      asked: asked.map((row) => row.body).reverse(),
      also: null,
      ai: await mayUseAiOnDrafts(staff),
      text: '',
      translation: null,
    },
    effect: { kind: 'answered' },
    thread: { residentId: thread.residentId, desk },
  }
}

/** Null when this colleague has no conversation with this client. */
async function prepareMessage(
  staff: PreparingStaff,
  residentId: string,
  {
    stepId,
    id,
    effect,
    also = null,
    values,
  }: {
    stepId: string
    id: ClientMessageId
    effect: PreparedEffect
    also?: string | null
    values?: MessageValues
  },
): Promise<PreparedWork | null> {
  const desk = defaultDesk(staff)
  const person = desk && (await findMessageResident(residentId, desk, staff))
  if (!desk || !person) return null
  const row = await db.query.resident.findFirst({
    where: eq(resident.id, residentId),
    columns: { languages: true },
  })
  const name = residentName(person)
  return {
    prepared: {
      kind: 'message',
      stepId,
      to: name,
      asked: [],
      also,
      ai: await mayUseAiOnDrafts(staff),
      ...clientMessage(id, { name, languages: row?.languages }, staff.name, values),
    },
    effect,
    thread: { residentId, desk },
  }
}
