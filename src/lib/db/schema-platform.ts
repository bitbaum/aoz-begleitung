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
import { foreignKey, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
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
