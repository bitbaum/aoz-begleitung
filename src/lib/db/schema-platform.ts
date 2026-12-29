/**
 * S5 platform tables: resident claim links and personal notifications.
 *
 * Re-exported by the last line of ./schema.ts, so `@/lib/db` and drizzle-kit
 * see them like every other table. Same conventions as schema.ts: Prisma-style
 * PascalCase names, TEXT ids minted app-side, TIMESTAMP(3), pinned constraint
 * names. References to schema.ts tables are lazy callbacks, because the two
 * modules import each other.
 */
import { createId } from '@paralleldrive/cuid2'
import { sql } from 'drizzle-orm'
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { resident, user } from './schema'

/**
 * A one-person, single-use link that lets a real client CLAIM the resident
 * profile staff created for them — the resident twin of `ClaimInvite`, under
 * the same rules (`lib/auth/claim-invites.ts`): only the SHA-256 hash of the
 * token is stored, it expires after CLAIM_INVITE_TTL_MS, issuing a new one
 * revokes the earlier unused ones, redeeming sets `usedAt`.
 *
 * A parallel table rather than a nullable `residentId` on ClaimInvite: that
 * table's `userId` is NOT NULL with a cascading FK, and relaxing it would make
 * every existing staff query answer "which kind of link is this?".
 *
 * Since login codes were retired (2026-12) this is the ONLY way a real person
 * is attached to an existing resident profile.
 */
export const residentClaimInvite = pgTable(
  'ResidentClaimInvite',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    tokenHash: text().notNull(),
    residentId: text().notNull(),
    createdById: text(),
    expiresAt: timestamp({ precision: 3, mode: 'date' }).notNull(),
    usedAt: timestamp({ precision: 3, mode: 'date' }),
    revokedAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('ResidentClaimInvite_tokenHash_key').using(
      'btree',
      table.tokenHash.asc().nullsLast(),
    ),
    index('ResidentClaimInvite_residentId_idx').using('btree', table.residentId.asc().nullsLast()),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ResidentClaimInvite_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [user.id],
      name: 'ResidentClaimInvite_createdById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/**
 * A person who said "no more of this mail" (the unsubscribe link of a digest
 * or reminder). Keyed by the identity, never by an email address: the address
 * can change, the choice must not.
 *
 * `subjectKind` is 'staff' (User.id) or 'resident' (Resident.id); `list` is
 * the kind of mail (`lib/notifications/lists.ts`). No FK because the subject
 * lives in one of two tables; a row for a deleted identity is inert.
 */
export const notificationOptOut = pgTable(
  'NotificationOptOut',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    subjectKind: text().notNull(),
    subjectId: text().notNull(),
    list: text().notNull(),
  },
  (table) => [
    uniqueIndex('NotificationOptOut_subject_list_key').using(
      'btree',
      table.subjectKind.asc().nullsLast(),
      table.subjectId.asc().nullsLast(),
      table.list.asc().nullsLast(),
    ),
  ],
)

/**
 * One personal mail that went out, so a second run of the daily cron (a manual
 * re-trigger, a restart mid-run) never sends it twice. `periodKey` names what
 * the mail was about: the ISO week of a digest ('2026-W50'), or a fact and its
 * milestone for a reminder ('permit:<id>:30').
 */
export const notificationDelivery = pgTable(
  'NotificationDelivery',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    sentAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    subjectKind: text().notNull(),
    subjectId: text().notNull(),
    list: text().notNull(),
    periodKey: text().notNull(),
  },
  (table) => [
    uniqueIndex('NotificationDelivery_subject_period_key').using(
      'btree',
      table.subjectKind.asc().nullsLast(),
      table.subjectId.asc().nullsLast(),
      table.list.asc().nullsLast(),
      table.periodKey.asc().nullsLast(),
    ),
  ],
)

/**
 * A presentation given to one person by link. The id IS the credential (an
 * unguessable cuid2 in the address): a presentation holds no personal data,
 * and an owner has to be able to copy the same link again later.
 *
 * Opening it counts here and nowhere else: how often and when last. No
 * address, no device, no reading time.
 */
export const presentationLink = pgTable(
  'PresentationLink',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    /** Id of a presentation in `lib/config/presentations.ts`. */
    presentation: text().notNull(),
    /** Who it is for, as the sender wrote it. Shown on the first page. */
    recipient: text().notNull(),
    createdById: text(),
    isSimulated: boolean().default(false).notNull(),
    revokedAt: timestamp({ precision: 3, mode: 'date' }),
    openedCount: integer().default(0).notNull(),
    lastOpenedAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    index('PresentationLink_createdAt_idx').using('btree', table.createdAt.desc().nullsLast()),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [user.id],
      name: 'PresentationLink_createdById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/** A question somebody asked from their presentation. Answered in the back office. */
export const presentationQuestion = pgTable(
  'PresentationQuestion',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    linkId: text().notNull(),
    body: text().notNull(),
    /** Where the answer goes; null when the person left none. */
    email: text(),
    doneAt: timestamp({ precision: 3, mode: 'date' }),
    reply: text(),
    repliedAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    index('PresentationQuestion_linkId_idx').using('btree', table.linkId.asc().nullsLast()),
    foreignKey({
      columns: [table.linkId],
      foreignColumns: [presentationLink.id],
      name: 'PresentationQuestion_linkId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

/** A person the seller talks to, and their organisation, added in the back office. */
export const growthProspect = pgTable('GrowthProspect', {
  id: text().primaryKey().$defaultFn(createId).notNull(),
  createdAt: timestamp({ precision: 3, mode: 'date' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  organisation: text().notNull(),
  /** The role to write to; a name changes, the role is who decides. */
  contactRole: text().notNull(),
  contactName: text(),
  email: text(),
  /** Why them, for the seller's own eyes. */
  why: text(),
  /** Somebody the seller knows: what they work on (`config/conversations.ts`), which picks the questions. */
  desk: text(),
  /** «du» or «sie», as the two of them speak. */
  address: text(),
})

/**
 * What happened with a prospect: one row per mail, answer or meeting, never
 * updated. Where somebody stands is computed from it (`@bitbaum/adminkit/growth`).
 * `prospectId` has no foreign key: this installation's own organisation is a
 * prospect that lives in `lib/config/growth.ts`.
 */
export const growthEvent = pgTable(
  'GrowthEvent',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    at: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    prospectId: text().notNull(),
    kind: text().notNull(),
    data: jsonb().$type<Record<string, string | number>>(),
    actorId: text(),
  },
  (table) => [
    index('GrowthEvent_prospectId_at_idx').using('btree', table.prospectId.asc(), table.at.asc()),
    foreignKey({
      columns: [table.actorId],
      foreignColumns: [user.id],
      name: 'GrowthEvent_actorId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)
