/**
 * Housing operations that run themselves — inspections and the move-in
 * checklist. Re-exported from `schema.ts` (one line at its end), so
 * `@/lib/db` exposes these like every other table.
 *
 * Every reference to a table in `schema.ts` is LAZY (inside the extra-config
 * callback), because `schema.ts` re-exports this file: an eager reference
 * would read a binding that the cycle has not initialised yet.
 *
 *   Inspection           one visit to one unit (optionally one room/spot):
 *                        move-out, move-in, periodic, other. Its checklist is a
 *                        SNAPSHOT of a config template in the survey question
 *                        schema (`config/inspection-templates.ts`), so editing a
 *                        template never rewrites an inspection already out.
 *   InspectionFinding    what the inspector found. A finding that needs repair
 *                        becomes a MaintenanceRequest on submit and points at it.
 *   MoveInChecklistItem  a TICKED item of a placement's move-in checklist. The
 *                        list itself is config (`config/move-in.ts`); a row
 *                        exists only for what was done, by whom, when.
 *
 *   ResidentLink         two residents who live / move together (staff-recorded).
 *
 * Minimum data: the inspection tables hold no resident id. Who lives in a unit
 * is already in Placement; an inspector's form is about the rooms, never
 * people. ResidentLink is staff-only and never reaches an inspector.
 */

import { createId } from '@paralleldrive/cuid2'
import { sql } from 'drizzle-orm'
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { housingUnit, maintenanceRequest, placement, placementSpot, resident, user } from './schema'

export const inspectionKind = pgEnum('InspectionKind', [
  'MOVE_OUT',
  'MOVE_IN',
  'PERIODIC_ELECTRICAL',
  'PERIODIC_FIRE_SAFETY',
  'PERIODIC_GENERAL',
  'OTHER',
])

export const inspectionStatus = pgEnum('InspectionStatus', [
  'TO_SCHEDULE',
  'SCHEDULED',
  'DONE',
  'CANCELLED',
])

export const inspection = pgTable(
  'Inspection',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    housingUnitId: text().notNull(),
    /** The room or bed, when the visit is about one (a move-out is). */
    spotId: text(),
    /** The placement whose end opened this inspection — the idempotency key of a move-out. */
    sourcePlacementId: text(),
    kind: inspectionKind().notNull(),
    status: inspectionStatus().default('TO_SCHEDULE').notNull(),
    /** The config template the checklist came from. */
    templateId: text().notNull(),
    /** Snapshot of the template's questions, validated by `surveyQuestionsSchema`. */
    questions: jsonb().notNull(),
    /** The visit window, Zurich wall-clock stored as instants. */
    scheduledFor: timestamp({ precision: 3, mode: 'date' }),
    scheduledUntil: timestamp({ precision: 3, mode: 'date' }),
    inspectorId: text(),
    scheduledById: text(),
    scheduledAt: timestamp({ precision: 3, mode: 'date' }),
    /** When the people living in the unit were told who comes when. */
    residentsNotifiedAt: timestamp({ precision: 3, mode: 'date' }),
    /** Validated against `questions` by `parseAnswers` at submit. */
    answers: jsonb(),
    /** The inspector's own closing note about the unit. */
    summary: text(),
    completedAt: timestamp({ precision: 3, mode: 'date' }),
    cancelledAt: timestamp({ precision: 3, mode: 'date' }),
    cancelReason: text(),
    createdById: text(),
  },
  (table) => [
    index('Inspection_status_idx').using('btree', table.status.asc().nullsLast()),
    index('Inspection_housingUnitId_idx').using('btree', table.housingUnitId.asc().nullsLast()),
    index('Inspection_inspectorId_idx').using('btree', table.inspectorId.asc().nullsLast()),
    // One move-out inspection per ended placement, however often the end is
    // retried. NULL source ids (periodic visits) never collide in Postgres.
    uniqueIndex('Inspection_sourcePlacementId_kind_key').using(
      'btree',
      table.sourcePlacementId.asc().nullsLast(),
      table.kind.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.housingUnitId],
      foreignColumns: [housingUnit.id],
      name: 'Inspection_housingUnitId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.spotId],
      foreignColumns: [placementSpot.id],
      name: 'Inspection_spotId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.sourcePlacementId],
      foreignColumns: [placement.id],
      name: 'Inspection_sourcePlacementId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.inspectorId],
      foreignColumns: [user.id],
      name: 'Inspection_inspectorId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.scheduledById],
      foreignColumns: [user.id],
      name: 'Inspection_scheduledById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [user.id],
      name: 'Inspection_createdById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

export const inspectionFinding = pgTable(
  'InspectionFinding',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    inspectionId: text().notNull(),
    description: text().notNull(),
    /** Where in the unit ("Küche", "Zimmer 2"). */
    location: text(),
    needsRepair: boolean().default(false).notNull(),
    /** A MaintenanceCategory value; validated in `housing-ops/inspections.ts`. */
    category: text(),
    /** The repair this finding opened, when it needed one. */
    maintenanceRequestId: text(),
  },
  (table) => [
    index('InspectionFinding_inspectionId_idx').using(
      'btree',
      table.inspectionId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.inspectionId],
      foreignColumns: [inspection.id],
      name: 'InspectionFinding_inspectionId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.maintenanceRequestId],
      foreignColumns: [maintenanceRequest.id],
      name: 'InspectionFinding_maintenanceRequestId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

export const moveInChecklistItem = pgTable(
  'MoveInChecklistItem',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    placementId: text().notNull(),
    /** A `MoveInItemId` from `config/move-in.ts`. */
    item: text().notNull(),
    doneAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    doneById: text(),
  },
  (table) => [
    uniqueIndex('MoveInChecklistItem_placementId_item_key').using(
      'btree',
      table.placementId.asc().nullsLast(),
      table.item.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.placementId],
      foreignColumns: [placement.id],
      name: 'MoveInChecklistItem_placementId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.doneById],
      foreignColumns: [user.id],
      name: 'MoveInChecklistItem_doneById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

/**
 * ResidentLink — two people who live / move together (Partner*in,
 * Familienmitglied). A fact staff record, not a score: the matcher puts the
 * linked person's flat first, and a move offers the other person along.
 *
 * One row per unordered pair, stored with `residentId < linkedResidentId`
 * (`orderedPair` in `housing-ops/resident-links.ts`), so the unique index
 * refuses the same pair twice in either direction. `kind` is a
 * `ResidentLinkKindId` from `config/resident-links.ts` — text, not an enum.
 * Both people are of one world (checked on write); deleting either person
 * removes the link.
 */
export const residentLink = pgTable(
  'ResidentLink',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    residentId: text().notNull(),
    linkedResidentId: text().notNull(),
    kind: text().notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    createdById: text(),
  },
  (table) => [
    uniqueIndex('ResidentLink_residentId_linkedResidentId_key').using(
      'btree',
      table.residentId.asc().nullsLast(),
      table.linkedResidentId.asc().nullsLast(),
    ),
    index('ResidentLink_linkedResidentId_idx').using(
      'btree',
      table.linkedResidentId.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ResidentLink_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.linkedResidentId],
      foreignColumns: [resident.id],
      name: 'ResidentLink_linkedResidentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.createdById],
      foreignColumns: [user.id],
      name: 'ResidentLink_createdById_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)
