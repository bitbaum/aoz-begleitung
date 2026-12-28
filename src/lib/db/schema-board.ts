/**
 * The board people use — tables added by the S1 board stream (2026-12-07).
 *
 * Re-exported from `schema.ts` by one line at its end, so `@/lib/db` and
 * drizzle-kit see these exactly like every other table. Same conventions as
 * there: PascalCase table names, TEXT ids minted app-side, TIMESTAMP(3), and
 * constraint names written out.
 *
 * ## Import cycle, and why it is safe
 *
 * `schema.ts` re-exports this file and this file references `user`, `resident`,
 * `opportunity` and `opportunityApplication` from it. Every such reference sits
 * inside a table's extra-config callback, which drizzle stores and calls LATER
 * (never at module evaluation), so the cycle never reads an uninitialised
 * binding. Nothing from `schema.ts` may be used at the top level here — the
 * enums and the bytea type are this file's own for that reason.
 * `board-schema.test.ts` builds every table's config to prove it.
 *
 * ## Minimum data
 *
 * - The FINDER of a listing lives only in `ClientFoundListing`; the listing
 *   itself never names them, so publishing it cannot expose them.
 * - A partner link holds an organisation's name and a token HASH, nothing else.
 * - A trial check-in is about the LISTING (did the work match the
 *   description?), never a rating of the person.
 */

import { createId } from '@paralleldrive/cuid2'
import { sql } from 'drizzle-orm'
import {
  boolean,
  customType,
  date,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { opportunity, opportunityApplication, resident, user } from './schema'

const bytes = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea'
  },
})

/** Who answered a trial check-in. @see lib/opportunities/trial.ts */
export const trialRespondent = pgEnum('TrialRespondent', ['CLIENT', 'HOST'])
/** Did the work match the listing? About the listing, not the person. */
export const trialMatch = pgEnum('TrialMatch', ['YES', 'PARTLY', 'NO'])
export const trialContinue = pgEnum('TrialContinue', ['YES', 'NO', 'UNSURE'])
export const listingCorrectionStatus = pgEnum('ListingCorrectionStatus', [
  'PENDING',
  'CONFIRMED',
  'DISMISSED',
])

/**
 * «Ich habe etwas gefunden» — a listing a client brought.
 *
 * One row per listing it produced (a DRAFT, reviewed by the desk). The finder
 * is recorded HERE and only here: the listing is shown to everyone once
 * published, without their name. `photo` is a picture of a notice, kept only
 * until the listing is published or archived (the coach reads it, then it is
 * deleted — `clearFoundPhoto`).
 */
export const clientFoundListing = pgTable(
  'ClientFoundListing',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    opportunityId: text().notNull(),
    /** Null once the person's record is gone; the listing stays. */
    residentId: text(),
    sourceUrl: text(),
    sourceText: text(),
    photo: bytes(),
    photoMimeType: text(),
    /** True when the AI assistant drafted the fields (disclosed to the client). */
    aiDrafted: boolean().default(false).notNull(),
  },
  (table) => [
    uniqueIndex('ClientFoundListing_opportunityId_key').using(
      'btree',
      table.opportunityId.asc().nullsLast(),
    ),
    index('ClientFoundListing_residentId_idx').using('btree', table.residentId.asc().nullsLast()),
    foreignKey({
      columns: [table.opportunityId],
      foreignColumns: [opportunity.id],
      name: 'ClientFoundListing_opportunityId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ClientFoundListing_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/**
 * A partner organisation's no-account link (B5). Only the SHA-256 hash of the
 * token is stored, like `ClaimInvite`. Revocable; never expires on its own,
 * because a partner posts a place a few times a year.
 */
export const partnerLink = pgTable(
  'PartnerLink',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    organisation: text().notNull(),
    tokenHash: text().notNull(),
    createdById: text(),
    revokedAt: timestamp({ precision: 3, mode: 'date' }),
    lastUsedAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('PartnerLink_tokenHash_key').using('btree', table.tokenHash.asc().nullsLast()),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [user.id],
      name: 'PartnerLink_createdById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/** Which listings came through which partner link. One link, many listings. */
export const partnerListing = pgTable(
  'PartnerListing',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    partnerLinkId: text().notNull(),
    opportunityId: text().notNull(),
  },
  (table) => [
    uniqueIndex('PartnerListing_opportunityId_key').using(
      'btree',
      table.opportunityId.asc().nullsLast(),
    ),
    index('PartnerListing_partnerLinkId_idx').using('btree', table.partnerLinkId.asc().nullsLast()),
    foreignKey({
      columns: [table.partnerLinkId],
      foreignColumns: [partnerLink.id],
      name: 'PartnerListing_partnerLinkId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.opportunityId],
      foreignColumns: [opportunity.id],
      name: 'PartnerListing_opportunityId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

/**
 * «Ich habe mich beworben bei …» for an application made ELSEWHERE (jobs.ch,
 * an employer's own site). Applications to a board listing are
 * `OpportunityApplication` rows; this keeps the coach's record complete for
 * the rest. Free text employer, the day only.
 */
export const externalApplication = pgTable(
  'ExternalApplication',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    residentId: text().notNull(),
    employer: text().notNull(),
    position: text(),
    appliedOn: date({ mode: 'string' }).notNull(),
  },
  (table) => [
    index('ExternalApplication_residentId_idx').using('btree', table.residentId.asc().nullsLast()),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ExternalApplication_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

/**
 * The trial check-in (B7): after the first day or two, the client — and the
 * host, through the partner link — say whether the work matched the listing.
 * One answer per respondent per application.
 */
export const trialCheckIn = pgTable(
  'TrialCheckIn',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    applicationId: text().notNull(),
    respondent: trialRespondent().notNull(),
    matchesDescription: trialMatch().notNull(),
    wantsToContinue: trialContinue().notNull(),
    listingWrong: boolean().default(false).notNull(),
    /** What is wrong in the listing, in the respondent's words. */
    note: text(),
  },
  (table) => [
    uniqueIndex('TrialCheckIn_applicationId_respondent_key').using(
      'btree',
      table.applicationId.asc().nullsLast(),
      table.respondent.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.applicationId],
      foreignColumns: [opportunityApplication.id],
      name: 'TrialCheckIn_applicationId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

/**
 * A correction to a listing that a check-in raised. The coach confirms it
 * (and edits the listing) or dismisses it; until then it waits on the listing.
 */
export const listingCorrection = pgTable(
  'ListingCorrection',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    opportunityId: text().notNull(),
    checkInId: text(),
    text: text().notNull(),
    status: listingCorrectionStatus().default('PENDING').notNull(),
    reviewedByUserId: text(),
    reviewedAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    index('ListingCorrection_opportunityId_status_idx').using(
      'btree',
      table.opportunityId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.opportunityId],
      foreignColumns: [opportunity.id],
      name: 'ListingCorrection_opportunityId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.checkInId],
      foreignColumns: [trialCheckIn.id],
      name: 'ListingCorrection_checkInId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.reviewedByUserId],
      foreignColumns: [user.id],
      name: 'ListingCorrection_reviewedByUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

export const jobLeadStatus = pgEnum('JobLeadStatus', ['NEW', 'TAKEN', 'SKIPPED'])

/**
 * A job somebody advertises elsewhere and that could go on the board: read
 * from a public list (`lib/leads/sources.ts`) or from an e-mail a coach pasted.
 * Only what a pointer needs (title, employer, place, link), never the text of
 * the advertisement. A person decides whether it becomes a listing.
 */
export const jobLead = pgTable(
  'JobLead',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    /** The source's id, or 'pasted'. */
    source: text().notNull(),
    /** What the source calls it; one advertisement is one row. */
    externalId: text().notNull(),
    title: text().notNull(),
    organisation: text().notNull(),
    location: text(),
    url: text(),
    /** Set when its source stopped listing it. */
    goneAt: timestamp({ precision: 3, mode: 'date' }),
    status: jobLeadStatus().default('NEW').notNull(),
    decidedAt: timestamp({ precision: 3, mode: 'date' }),
    decidedByUserId: text(),
    /** The listing it became. */
    opportunityId: text(),
    isSimulated: boolean().default(false).notNull(),
  },
  (table) => [
    uniqueIndex('JobLead_source_externalId_key').using(
      'btree',
      table.source.asc().nullsLast(),
      table.externalId.asc().nullsLast(),
    ),
    index('JobLead_status_idx').using('btree', table.status.asc().nullsLast()),
    foreignKey({
      columns: [table.decidedByUserId],
      foreignColumns: [user.id],
      name: 'JobLead_decidedByUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.opportunityId],
      foreignColumns: [opportunity.id],
      name: 'JobLead_opportunityId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)
