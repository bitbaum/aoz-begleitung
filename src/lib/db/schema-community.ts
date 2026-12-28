/**
 * The people and places around a client.
 *
 * Re-exported from `schema.ts` by one line at its end, so `@/lib/db` and
 * drizzle-kit see these tables like every other.
 *
 * The import below is circular on purpose and safe: `user` and `resident` are
 * only read inside foreign-key builders, which drizzle calls lazily, never at
 * module evaluation. Do not reference them at the top level of this file.
 *
 * Naming follows `schema.ts`: PascalCase tables, text ids minted app-side,
 * TIMESTAMP(3), and every index/FK name pinned the way Prisma would have
 * written it.
 *
 * What is deliberately NOT here:
 *  - no reason column on a declined volunteer or an ended tandem. Either side
 *    may end a tandem without giving one, and the product keeps no verdict
 *    about a person;
 *  - no free-text field about a client's life on a meeting. The log is two
 *    short lines ("met, practised German") — `TandemMeeting_note_short`
 *    enforces it in the database as well as in the form.
 */

import { createId } from '@paralleldrive/cuid2'
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type { ClientNoticeKind } from '@/lib/config/client-notices'
import type { GoalId } from '@/lib/config/goals'
import type { TandemCheckInAnswer } from '@/lib/config/tandem'
import { activity, resident, user } from './schema'

// ── Directory (B12) ──────────────────────────────────────────────────────────

/**
 * An organisation or professional everyone deals with — a Sozialamt, a dentist,
 * an insurer. `kind` is TEXT validated against `config/directory.ts`, not a
 * database enum: the kinds are domain configuration, and another operator (a
 * student residence, a prison) swaps the list without a migration.
 *
 * `attributes` holds per-kind facts ("takes new patients") validated per kind
 * with zod in the same config. `staffNote` is never shown to clients.
 */
export const directoryEntry = pgTable(
  'DirectoryEntry',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    kind: text().notNull(),
    name: text().notNull(),
    address: text(),
    town: text(),
    phone: text(),
    email: text(),
    website: text(),
    openingHours: text(),
    /** ISO 639-1 codes, e.g. `ti`, `ar`. */
    languages: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    attributes: jsonb()
      .default(sql`'{}'::jsonb`)
      .notNull(),
    staffNote: text(),
    /** Retired entries stay so client facts that point at them keep their history. */
    active: boolean().default(true).notNull(),
    createdByUserId: text(),
    updatedByUserId: text(),
  },
  (table) => [
    index('DirectoryEntry_kind_idx').using('btree', table.kind.asc().nullsLast()),
    index('DirectoryEntry_active_idx').using('btree', table.active.asc().nullsLast()),
    foreignKey({
      columns: [table.createdByUserId],
      foreignColumns: [user.id],
      name: 'DirectoryEntry_createdByUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.updatedByUserId],
      foreignColumns: [user.id],
      name: 'DirectoryEntry_updatedByUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

// ── Tandem (B15) ─────────────────────────────────────────────────────────────

/** APPLIED → VETTED → ACTIVE ⇄ PAUSED; DECLINED from APPLIED or VETTED. @see config/tandem.ts */
export const tandemVolunteerStatus = pgEnum('TandemVolunteerStatus', [
  'APPLIED',
  'VETTED',
  'ACTIVE',
  'PAUSED',
  'DECLINED',
])

export const tandemRequestStatus = pgEnum('TandemRequestStatus', ['OPEN', 'PAIRED', 'WITHDRAWN'])

/** PROPOSED until BOTH said yes; nothing is shared before ACTIVE. */
export const tandemStatus = pgEnum('TandemStatus', ['PROPOSED', 'ACTIVE', 'ENDED'])

/** Who ended a tandem or wrote a meeting line. Never why. */
export const tandemParty = pgEnum('TandemParty', ['CLIENT', 'VOLUNTEER', 'COORDINATOR'])

/**
 * A member of the public who offered to help one to one.
 *
 * Registered through the public page; sees NOTHING about anyone until the
 * coordination has vetted them and a client has said yes to a pairing. The
 * staff account (`userId`, role TANDEM) is created only once they are
 * ACTIVE, through the existing claim-link mechanism.
 */
export const tandemVolunteer = pgTable(
  'TandemVolunteer',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    firstName: text().notNull(),
    lastName: text().notNull(),
    /** Stored lower-case; one registration per address. */
    email: text().notNull(),
    phone: text(),
    languages: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    /** Ids from TANDEM_OFFERS. */
    offers: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    /** Ids from TANDEM_AVAILABILITY. */
    availability: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    /** District or town, in their words. */
    area: text(),
    /** A trade or sport they named, when they offered one. */
    offerDetail: text(),
    codeOfConductAcceptedAt: timestamp({ precision: 3, mode: 'date' }).notNull(),
    status: tandemVolunteerStatus().default('APPLIED').notNull(),
    introTalkOn: date({ mode: 'string' }),
    codeOfConductSignedOn: date({ mode: 'string' }),
    /** Ids from TANDEM_REQUIRED_CHECKS that the coordination has seen. */
    checksDone: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    vettedByUserId: text(),
    vettedAt: timestamp({ precision: 3, mode: 'date' }),
    /** The TANDEM account, once ACTIVE. */
    userId: text(),
    /**
     * An invented volunteer of the simulated world behind /demo. A real
     * coordinator never sees one; a demo persona sees only these.
     * @see lib/simulation/world.ts
     */
    isSimulated: boolean().default(false).notNull(),
  },
  (table) => [
    uniqueIndex('TandemVolunteer_email_key').using('btree', table.email.asc().nullsLast()),
    uniqueIndex('TandemVolunteer_userId_key').using('btree', table.userId.asc().nullsLast()),
    index('TandemVolunteer_status_idx').using('btree', table.status.asc().nullsLast()),
    foreignKey({
      columns: [table.vettedByUserId],
      foreignColumns: [user.id],
      name: 'TandemVolunteer_vettedByUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: 'TandemVolunteer_userId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/**
 * A client asking for a tandem, in the client's own terms. `shownName` and
 * `note` are what the client CHOSE to let a volunteer see — the volunteer is
 * never shown anything from the resident row itself.
 */
export const tandemRequest = pgTable(
  'TandemRequest',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    residentId: text().notNull(),
    /** The first name the volunteer will see. */
    shownName: text().notNull(),
    /** Ids from TANDEM_OFFERS — what they want to learn. */
    wants: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    languages: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    availability: text()
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    area: text(),
    /** Optional, shown to the volunteer after both said yes. */
    note: text(),
    status: tandemRequestStatus().default('OPEN').notNull(),
  },
  (table) => [
    index('TandemRequest_residentId_idx').using('btree', table.residentId.asc().nullsLast()),
    index('TandemRequest_status_idx').using('btree', table.status.asc().nullsLast()),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'TandemRequest_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

export const tandem = pgTable(
  'Tandem',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    requestId: text().notNull(),
    residentId: text().notNull(),
    volunteerId: text().notNull(),
    status: tandemStatus().default('PROPOSED').notNull(),
    proposedByUserId: text(),
    /** The pairing reasons shown to the coordinator when proposed — the receipt for the decision. */
    reasons: jsonb()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    clientAgreedAt: timestamp({ precision: 3, mode: 'date' }),
    volunteerAgreedAt: timestamp({ precision: 3, mode: 'date' }),
    startsOn: date({ mode: 'string' }),
    /** The next "how is it going?"; moves on once both have answered. */
    reviewOn: date({ mode: 'string' }),
    /** What the two want to manage together, one line, written by either. */
    focus: text(),
    endedAt: timestamp({ precision: 3, mode: 'date' }),
    endedBy: tandemParty(),
  },
  (table) => [
    index('Tandem_residentId_idx').using('btree', table.residentId.asc().nullsLast()),
    index('Tandem_volunteerId_idx').using('btree', table.volunteerId.asc().nullsLast()),
    index('Tandem_status_idx').using('btree', table.status.asc().nullsLast()),
    foreignKey({
      columns: [table.requestId],
      foreignColumns: [tandemRequest.id],
      name: 'Tandem_requestId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'Tandem_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.volunteerId],
      foreignColumns: [tandemVolunteer.id],
      name: 'Tandem_volunteerId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.proposedByUserId],
      foreignColumns: [user.id],
      name: 'Tandem_proposedByUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    check(
      'Tandem_active_needs_both',
      sql`"status" <> 'ACTIVE' OR ("clientAgreedAt" IS NOT NULL AND "volunteerAgreedAt" IS NOT NULL)`,
    ),
  ],
)

/** "Met, practised German." Two short lines, never content about the client's life. */
export const tandemMeeting = pgTable(
  'TandemMeeting',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    tandemId: text().notNull(),
    metOn: date({ mode: 'string' }).notNull(),
    note: text().notNull(),
    loggedBy: tandemParty().notNull(),
  },
  (table) => [
    index('TandemMeeting_tandemId_idx').using('btree', table.tandemId.asc().nullsLast()),
    foreignKey({
      columns: [table.tandemId],
      foreignColumns: [tandem.id],
      name: 'TandemMeeting_tandemId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    check('TandemMeeting_note_short', sql`char_length("note") <= 160`),
  ],
)

/**
 * The next meeting of a pair: one proposes a time and place, the other says
 * yes. At most one open per tandem; it closes as held or cancelled.
 */
export const tandemPlan = pgTable(
  'TandemPlan',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    tandemId: text().notNull(),
    startsAt: timestamp({ precision: 3, mode: 'date' }).notNull(),
    place: text().notNull(),
    proposedBy: tandemParty().notNull(),
    confirmedAt: timestamp({ precision: 3, mode: 'date' }),
    /** Held, cancelled or replaced: no longer the next meeting. */
    closedAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('TandemPlan_one_open_key')
      .using('btree', table.tandemId.asc().nullsLast())
      .where(sql`"closedAt" IS NULL`),
    foreignKey({
      columns: [table.tandemId],
      foreignColumns: [tandem.id],
      name: 'TandemPlan_tandemId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    check('TandemPlan_place_short', sql`char_length("place") <= 120`),
  ],
)

/**
 * One tap on "how is it going?" (or "I would like to talk", any time). Only
 * the coordination sees it. No free text, so nothing about a life lands here.
 */
export const tandemCheckIn = pgTable(
  'TandemCheckIn',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    tandemId: text().notNull(),
    party: tandemParty().notNull(),
    answer: text().$type<TandemCheckInAnswer>().notNull(),
    /** Set when the coordination has talked to them. */
    handledAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    index('TandemCheckIn_tandemId_idx').using('btree', table.tandemId.asc().nullsLast()),
    foreignKey({
      columns: [table.tandemId],
      foreignColumns: [tandem.id],
      name: 'TandemCheckIn_tandemId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    check('TandemCheckIn_answer_known', sql`"answer" IN ('GOOD', 'OKAY', 'TALK')`),
  ],
)

/**
 * The pair's own conversation: the client (resident) and the volunteer (their
 * TANDEM account, `authorUserId`). The coordination may READ it for
 * safeguarding and never writes in it. @see lib/tandem/thread.ts
 *
 * Its own table, not `Message`: a `MessageThread` is the ONE resident ↔ team
 * thread per resident (`MessageThread_residentId_key`), and every one of them
 * is listed in the staff inbox — a tandem's words there would be read by the
 * whole team. The columns mirror `Message`, so `lib/messaging/thread.ts` (read
 * state, own/unread, ThreadKit merge) applies unchanged.
 */
export const tandemMessage = pgTable(
  'TandemMessage',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    tandemId: text().notNull(),
    authorResidentId: text(),
    authorUserId: text(),
    body: text().notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    /** When the OTHER member opened the thread. A coordinator's read never sets it. */
    readAt: timestamp({ precision: 3, mode: 'date' }),
    /** The message this one answers. Its id only: checked against the thread on write. */
    replyToId: text(),
  },
  (table) => [
    index('TandemMessage_tandemId_createdAt_idx').using(
      'btree',
      table.tandemId.asc().nullsLast(),
      table.createdAt.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.tandemId],
      foreignColumns: [tandem.id],
      name: 'TandemMessage_tandemId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.authorResidentId],
      foreignColumns: [resident.id],
      name: 'TandemMessage_authorResidentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.authorUserId],
      foreignColumns: [user.id],
      name: 'TandemMessage_authorUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    check(
      'TandemMessage_one_author',
      sql`("authorResidentId" IS NOT NULL) <> ("authorUserId" IS NOT NULL)`,
    ),
    check('TandemMessage_body_length', sql`char_length("body") <= 4000`),
  ],
)

// ── First-run tour (B14) ─────────────────────────────────────────────────────

/** One row per resident who closed the portal tour. Absence = show it. */
export const portalTourDismissal = pgTable(
  'PortalTourDismissal',
  {
    residentId: text().primaryKey().notNull(),
    dismissedAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'PortalTourDismissal_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

// ── F4 agenda: «Ich komme» / «Interesse» on an activity ─────────────────────

/** What a client says about a published activity. One row per client and activity. */
export const ACTIVITY_INTEREST_STATUSES = ['GOING', 'INTERESTED'] as const

/**
 * A client’s own answer to an activity in the agenda. It is theirs: it never
 * feeds a decision about them, and other clients see only a count, never who.
 * Withdrawing deletes the row.
 */
export const activityInterest = pgTable(
  'ActivityInterest',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    residentId: text().notNull(),
    activityId: text().notNull(),
    /** GOING | INTERESTED — ACTIVITY_INTEREST_STATUSES. */
    status: text().notNull(),
  },
  (table) => [
    uniqueIndex('ActivityInterest_residentId_activityId_key').using(
      'btree',
      table.residentId.asc().nullsLast(),
      table.activityId.asc().nullsLast(),
    ),
    index('ActivityInterest_activityId_idx').using('btree', table.activityId.asc().nullsLast()),
    check('ActivityInterest_status_check', sql`"status" IN ('GOING', 'INTERESTED')`),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ActivityInterest_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.activityId],
      foreignColumns: [activity.id],
      name: 'ActivityInterest_activityId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

// ── F4: a staff member recommends an activity to one client ─────────────────

/**
 * «Empfohlen von <Name>»: a member of the client's team points them to one
 * published activity. One row per client and activity; recommending again
 * just changes who recommended it. Shown only to that client.
 */
export const activityRecommendation = pgTable(
  'ActivityRecommendation',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    residentId: text().notNull(),
    activityId: text().notNull(),
    recommendedById: text(),
  },
  (table) => [
    uniqueIndex('ActivityRecommendation_residentId_activityId_key').using(
      'btree',
      table.residentId.asc().nullsLast(),
      table.activityId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ActivityRecommendation_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.activityId],
      foreignColumns: [activity.id],
      name: 'ActivityRecommendation_activityId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.recommendedById],
      foreignColumns: [user.id],
      name: 'ActivityRecommendation_recommendedById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/**
 * "There is something new for you": one line on the client's home when the
 * team decided or answered something. It holds WHAT KIND of thing and where to
 * read it, never the content. @see lib/notices/client.ts
 */
export const clientNotice = pgTable(
  'ClientNotice',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    /** Moves forward when the same thing changes again. */
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    residentId: text().notNull(),
    kind: text().$type<ClientNoticeKind>().notNull(),
    /** The row it is about, so one thing is one line. */
    subjectId: text().notNull(),
    seenAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('ClientNotice_residentId_kind_subjectId_key').using(
      'btree',
      table.residentId.asc().nullsLast(),
      table.kind.asc().nullsLast(),
      table.subjectId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ClientNotice_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

/**
 * What a client says they want to achieve. Chosen by them, seen by their team;
 * `takenById` is the colleague who said "I will help with this". Never an
 * input to a decision. @see config/goals.ts
 */
export const clientGoal = pgTable(
  'ClientGoal',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    residentId: text().notNull(),
    goal: text().$type<GoalId>().notNull(),
    takenById: text(),
    takenAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('ClientGoal_residentId_goal_key').using(
      'btree',
      table.residentId.asc().nullsLast(),
      table.goal.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ClientGoal_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.takenById],
      foreignColumns: [user.id],
      name: 'ClientGoal_takenById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/**
 * «Später»: a step a colleague put aside until a day they chose. It returns by
 * itself on that day, so putting something aside never loses it. `stepId` is
 * the kind and the row it is about. @see lib/next/steps.ts
 */
export const staffStepLater = pgTable(
  'StaffStepLater',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    userId: text().notNull(),
    stepId: text().notNull(),
    until: timestamp({ precision: 3, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('StaffStepLater_userId_stepId_key').using(
      'btree',
      table.userId.asc().nullsLast(),
      table.stepId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: 'StaffStepLater_userId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)
