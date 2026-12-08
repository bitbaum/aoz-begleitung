/**
 * S6 marketplace tables: photos on a post, and residents' reports of a post.
 *
 * Re-exported by the last lines of ./schema.ts, so `@/lib/db` and drizzle-kit
 * see them like every other table. Same conventions as schema.ts: Prisma-style
 * PascalCase names, TEXT ids minted app-side, TIMESTAMP(3), pinned constraint
 * names. References to schema.ts tables live in the extra-config callback,
 * which runs lazily, because the two modules import each other.
 */
import { createId } from '@paralleldrive/cuid2'
import { sql } from 'drizzle-orm'
import {
  customType,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { marketplacePost, resident, user } from './schema'

// Same bytea mapping as schema.ts (not exported there).
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea'
  },
})

/**
 * Up to three photos of a post, stored like ResidentPhoto: small (client
 * resized, server capped at PHOTO_LIMITS.maxBytes) and in Postgres, so a
 * backup of the database is a backup of the board. `position` orders the
 * gallery and, being unique per post, caps how many a race can insert.
 */
export const marketplacePhoto = pgTable(
  'MarketplacePhoto',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    postId: text().notNull(),
    position: integer().notNull(),
    data: bytea().notNull(),
    mimeType: text().notNull(),
  },
  (table) => [
    uniqueIndex('MarketplacePhoto_postId_position_key').using(
      'btree',
      table.postId.asc().nullsLast(),
      table.position.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.postId],
      foreignColumns: [marketplacePost.id],
      name: 'MarketplacePhoto_postId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

/**
 * A resident flags a post for staff. One report per person per post (a second
 * press changes nothing). `resolvedAt` is set when staff hide the post or
 * dismiss the reports, so the moderation page lists what is still waiting.
 */
export const marketplaceReport = pgTable(
  'MarketplaceReport',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    postId: text().notNull(),
    reporterId: text().notNull(),
    /** A code from MARKETPLACE_REPORT_REASONS (config, not an enum: vocabulary). */
    reason: text().notNull(),
    note: text(),
    resolvedAt: timestamp({ precision: 3, mode: 'date' }),
    resolvedById: text(),
  },
  (table) => [
    uniqueIndex('MarketplaceReport_postId_reporterId_key').using(
      'btree',
      table.postId.asc().nullsLast(),
      table.reporterId.asc().nullsLast(),
    ),
    index('MarketplaceReport_resolvedAt_idx').using('btree', table.resolvedAt.asc().nullsFirst()),
    foreignKey({
      columns: [table.postId],
      foreignColumns: [marketplacePost.id],
      name: 'MarketplaceReport_postId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.reporterId],
      foreignColumns: [resident.id],
      name: 'MarketplaceReport_reporterId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.resolvedById],
      foreignColumns: [user.id],
      name: 'MarketplaceReport_resolvedById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)
