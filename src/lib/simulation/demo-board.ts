/**
 * The board of the simulated world: listings, and who stands where with them.
 *
 * Written by the simulation seed and refreshed when somebody opens the demo
 * (`ensureDemoBoard`), because the dates are relative to today: a board seeded
 * in autumn would otherwise be expired and empty in spring.
 *
 * Writes ONLY `isSimulated` rows. Parents are checked in the database first,
 * and a row id that belongs to the real world stops the whole write.
 */
import { and, asc, count, eq, gt, inArray, ne } from 'drizzle-orm'
import {
  clientPermit,
  db as appDb,
  opportunity,
  opportunityApplication,
  resident,
  user,
} from '@/lib/db'
import { logger } from '@/lib/logger'
import type { TaskMixTaskId } from '@/lib/config/task-mix'
import { DEMO_LISTINGS } from './demo-listings'
import { demoDayIsFresh, writeDemoDay } from './demo-day'
import { demoWorkIsFresh, writeDemoWork } from './demo-work'
import { personaByKey, personaCode } from './personas'

type Db = typeof appDb

const DAY_MS = 24 * 60 * 60 * 1000
const RUN_DAYS = 180
/** Refresh once a listing has less than this left. */
const FRESH_DAYS = 90

export const listingId = (key: string) => `sim-offer-${key}`

export interface DemoBoardParents {
  now: Date
  clientId: string
  jobcoachId: string
  coordinatorId: string
  /** Other invented people, for applications beside the client persona's own. */
  otherResidentIds: readonly string[]
}

export function buildBoardRows(ctx: DemoBoardParents) {
  const inDays = (days: number) => new Date(ctx.now.getTime() + days * DAY_MS)
  const listings = DEMO_LISTINGS.map(
    ({ key, desk, startsInDays, applicants: _applicants, contact, status, ...listing }) => {
      const owner = desk === 'jobcoach' ? ctx.jobcoachId : ctx.coordinatorId
      return {
        ...listing,
        id: listingId(key),
        createdAt: ctx.now,
        updatedAt: ctx.now,
        status: status ?? ('PUBLISHED' as const),
        isSimulated: true,
        requirementNote: listing.requirementNote ?? null,
        typicalDay: listing.typicalDay || null,
        contactName: contact ?? null,
        contactEmail: contact ? `kontakt@${key}.example` : null,
        startsAt: inDays(startsInDays),
        endsAt: inDays(startsInDays + RUN_DAYS),
        createdByUserId: owner,
        updatedByUserId: owner,
      }
    },
  )

  let next = 0
  const others = DEMO_LISTINGS.flatMap((listing) =>
    (listing.applicants ?? []).flatMap((applicant, index) => {
      const residentId = ctx.otherResidentIds[next++]
      if (!residentId) return []
      return [
        {
          id: `sim-application-${listing.key}-${index}`,
          opportunityId: listingId(listing.key),
          residentId,
          stage: applicant.stage,
          createdBy: applicant.createdBy,
          supportedByUserId:
            applicant.stage === 'INTERESTED' && applicant.createdBy === 'RESIDENT'
              ? null
              : listing.desk === 'jobcoach'
                ? ctx.jobcoachId
                : ctx.coordinatorId,
          note: null,
          stageChangedAt: ctx.now,
        },
      ]
    }),
  )

  const applications = [
    {
      id: 'sim-application-proposal',
      opportunityId: listingId('work'),
      residentId: ctx.clientId,
      stage: 'INTERESTED' as const,
      createdBy: 'STAFF' as const,
      supportedByUserId: ctx.jobcoachId,
      note: 'Das könnte zu Ihnen passen. Wollen wir es zusammen anschauen?',
      stageChangedAt: ctx.now,
    },
    {
      id: 'sim-application-interest',
      opportunityId: listingId('volunteering'),
      residentId: ctx.clientId,
      stage: 'INTERESTED' as const,
      createdBy: 'RESIDENT' as const,
      supportedByUserId: null,
      note: 'Ich möchte gern mithelfen.',
      stageChangedAt: ctx.now,
    },
    // A proposal the client has said yes to: the letter can go out.
    {
      id: 'sim-application-agreed',
      opportunityId: listingId('warehouse'),
      residentId: ctx.clientId,
      stage: 'INTERESTED' as const,
      createdBy: 'STAFF' as const,
      supportedByUserId: ctx.jobcoachId,
      residentAnswer: 'ACCEPTED',
      residentAnsweredAt: ctx.now,
      note: null,
      stageChangedAt: ctx.now,
    },
    ...others,
  ]
  return { listings, applications }
}

/** One person in five on a list has nothing yet: that is the work that is left. */
const WITHOUT_PLACE_EVERY = 5

/**
 * Applications for the people on one specialist's list. First contact came
 * within weeks of arriving; whoever has been here longer has started.
 */
export function planCaseloadApplications({
  people,
  desk,
  staffId,
  now,
}: {
  people: readonly { id: string; createdAt: Date; goalTasks: readonly TaskMixTaskId[] | null }[]
  desk: 'jobcoach' | 'coordinator'
  staffId: string
  now: Date
}) {
  const listings = DEMO_LISTINGS.filter((row) => row.desk === desk && !row.status)
  // Somewhere they said they want to work, where the board has such a place.
  const place = (goals: readonly TaskMixTaskId[], index: number) => {
    const wanted = listings.filter((row) =>
      goals.some((task) => ['MAIN', 'ALSO'].includes(row.taskMix?.[task] ?? '')),
    )
    const choice = wanted.length > 0 ? wanted : listings
    return choice[index % choice.length]
  }
  return people.flatMap((person, index) => {
    if (index % WITHOUT_PLACE_EVERY === WITHOUT_PLACE_EVERY - 1) return []
    const contact = new Date(
      Math.min(
        person.createdAt.getTime() + (10 + ((index * 7) % 35)) * DAY_MS,
        now.getTime() - DAY_MS,
      ),
    )
    const settled = now.getTime() - contact.getTime() > 90 * DAY_MS
    const stage = settled
      ? ('STARTED' as const)
      : (['APPLIED', 'INTERVIEW', 'ACCEPTED'] as const)[index % 3]
    return [
      {
        residentId: person.id,
        opportunityId: listingId(place(person.goalTasks ?? [], index).key),
        stage,
        createdAt: contact,
        // Some moved this week, some have gone quiet: the coach's list asks.
        stageChangedAt: settled
          ? new Date(contact.getTime() + 21 * DAY_MS)
          : new Date(
              Math.max(contact.getTime(), now.getTime() - (2 + ((index * 5) % 14)) * DAY_MS),
            ),
        createdBy: 'STAFF' as const,
        supportedByUserId: staffId,
        residentAnswer: 'ACCEPTED',
        residentAnsweredAt: contact,
      },
    ]
  })
}

/** Put the board as described above, whatever a presenter changed on it. */
export async function writeDemoBoard(db: Db, parents: DemoBoardParents) {
  const [people, staff] = await Promise.all([
    db.query.resident.findMany({
      where: and(
        inArray(resident.id, [parents.clientId, ...parents.otherResidentIds]),
        eq(resident.isSimulated, true),
      ),
      columns: { id: true },
    }),
    db.query.user.findMany({
      where: and(
        inArray(user.id, [parents.jobcoachId, parents.coordinatorId]),
        eq(user.isSimulated, true),
      ),
      columns: { id: true },
    }),
  ])
  if (people.length !== parents.otherResidentIds.length + 1 || staff.length !== 2)
    return { written: 0, reason: 'simulated parent check refused' }

  const rows = buildBoardRows(parents)
  const ids = rows.listings.map((row) => row.id)
  return db.transaction(async (tx) => {
    // A deterministic id is not proof of ownership.
    const existing = await tx.query.opportunity.findMany({
      where: inArray(opportunity.id, ids),
      columns: { isSimulated: true },
    })
    if (existing.some((row) => row.isSimulated !== true))
      return { written: 0, reason: 'listing id belongs to real data' }

    for (const { id, createdAt, ...values } of rows.listings) {
      await tx
        .insert(opportunity)
        .values({ id, createdAt, ...values })
        .onConflictDoUpdate({
          target: opportunity.id,
          set: {
            ...values,
            takenAt: null,
            contactPhone: null,
            website: null,
          },
          setWhere: eq(opportunity.isSimulated, true),
        })
    }
    const applications = await tx
      .insert(opportunityApplication)
      .values(rows.applications)
      .onConflictDoNothing()
      .returning({ id: opportunityApplication.id })
    // The client persona has a permit on file, so the board shows how one
    // entry is used everywhere.
    await tx
      .insert(clientPermit)
      .values({ residentId: parents.clientId, type: 'F' })
      .onConflictDoNothing()
    return {
      written: rows.listings.length + applications.length,
      reason: 'invented listings and applications',
    }
  })
}

/** Whether every invented listing is there and still has time to run. */
async function boardIsFresh(now: Date): Promise<boolean> {
  const [row] = await appDb
    .select({ n: count() })
    .from(opportunity)
    .where(
      and(
        inArray(
          opportunity.id,
          DEMO_LISTINGS.map((listing) => listingId(listing.key)),
        ),
        eq(opportunity.isSimulated, true),
        gt(opportunity.endsAt, new Date(now.getTime() + FRESH_DAYS * DAY_MS)),
      ),
    )
  return row.n === DEMO_LISTINGS.length
}

/**
 * Called when a demo persona signs in. Usually a few small reads and nothing else.
 * Never stops the sign-in: a demo with an old board beats no demo.
 */
export async function ensureDemoBoard(now = new Date()): Promise<void> {
  try {
    const code = (key: string) => {
      const persona = personaByKey(key)
      return persona ? personaCode(persona) : ''
    }
    const [client, staff] = await Promise.all([
      appDb.query.resident.findFirst({
        where: and(eq(resident.code, code('klient')), eq(resident.isSimulated, true)),
        columns: { id: true },
      }),
      appDb.query.user.findMany({
        where: and(
          inArray(user.code, [code('jobcoach'), code('freiwilligenarbeit')]),
          eq(user.isSimulated, true),
        ),
        columns: { id: true, code: true },
      }),
    ])
    if (client && !(await demoWorkIsFresh(appDb, client.id, now)))
      await writeDemoWork(appDb, { clientId: client.id, placeId: listingId('warehouse'), now })
    if (!(await demoDayIsFresh(appDb, now))) await writeDemoDay(appDb, now)
    if (await boardIsFresh(now)) return
    const jobcoach = staff.find((row) => row.code === code('jobcoach'))
    const coordinator = staff.find((row) => row.code === code('freiwilligenarbeit'))
    if (!client || !jobcoach || !coordinator) return
    const others = await appDb.query.resident.findMany({
      where: and(eq(resident.isSimulated, true), ne(resident.id, client.id)),
      columns: { id: true },
      orderBy: [asc(resident.id)],
      limit: 12,
    })
    await writeDemoBoard(appDb, {
      now,
      clientId: client.id,
      jobcoachId: jobcoach.id,
      coordinatorId: coordinator.id,
      otherResidentIds: others.map((row) => row.id),
    })
  } catch (error) {
    logger.errorWithCause('Failed to refresh the demo board', error)
  }
}
