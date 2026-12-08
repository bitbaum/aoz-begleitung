/**
 * Standing household tasks with fair automatic turns. Re-exported from
 * `schema.ts` (one line at its end), so `@/lib/db` exposes these like every
 * other table. Every reference to a table in `schema.ts` is LAZY (inside the
 * extra-config callback) because of that re-export cycle.
 *
 *   ChoreOccurrence  one ROUND of a standing task: the days it covers
 *                    (`windowStart`–`dueDate`, Zurich calendar days), whose turn
 *                    it is and WHY (`assignReason`, the engine's TurnReason),
 *                    and how it ended — DONE (by whom, which completion),
 *                    MISSED (a fact, no verdict) or CANCELLED (task archived).
 *   ChorePause       "abwesend bis …", illness, an agreed exemption: the
 *                    person gets no turns and is charged no share for those
 *                    days. Set by the person or by staff.
 *   ChoreChange      who changed what on a task (edit, archive, pause, swap,
 *                    hand-on) — the flat's own honest history, readable by
 *                    everyone in it. Staff audit keeps its own log as well.
 *
 * The rules live in `lib/chores/engine` (pure); `lib/chores/standing.ts` is
 * the only writer of rounds.
 */
import { createId } from '@paralleldrive/cuid2'
import { sql } from 'drizzle-orm'
import {
  date,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { householdTask, housingUnit, resident, taskCompletion, user } from './schema'

export const CHORE_OCCURRENCE_STATUSES = ['OPEN', 'DONE', 'MISSED', 'CANCELLED'] as const
export type ChoreOccurrenceStatus = (typeof CHORE_OCCURRENCE_STATUSES)[number]

export const choreOccurrence = pgTable(
  'ChoreOccurrence',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    taskId: text().notNull(),
    housingUnitId: text().notNull(),
    windowStart: date({ mode: 'string' }).notNull(),
    dueDate: date({ mode: 'string' }).notNull(),
    /** OPEN | DONE | MISSED | CANCELLED — text, so a new state needs no enum migration. */
    status: text().$type<ChoreOccurrenceStatus>().default('OPEN').notNull(),
    /** Null only when nobody in the flat can hold it right now. */
    assignedResidentId: text(),
    /** The engine's TurnReason — rendered as the "why", in the reader's language. */
    assignReason: jsonb(),
    /** Excused from THIS round only (a one-off exemption). */
    exemptResidentIds: text()
      .array()
      .default(sql`ARRAY[]::TEXT[]`),
    doneByResidentId: text(),
    completionId: text(),
    closedAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('ChoreOccurrence_taskId_dueDate_key').using(
      'btree',
      table.taskId.asc().nullsLast(),
      table.dueDate.asc().nullsLast(),
    ),
    index('ChoreOccurrence_housingUnitId_status_idx').using(
      'btree',
      table.housingUnitId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    index('ChoreOccurrence_assignedResidentId_status_idx').using(
      'btree',
      table.assignedResidentId.asc().nullsLast(),
      table.status.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.taskId],
      foreignColumns: [householdTask.id],
      name: 'ChoreOccurrence_taskId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.housingUnitId],
      foreignColumns: [housingUnit.id],
      name: 'ChoreOccurrence_housingUnitId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.assignedResidentId],
      foreignColumns: [resident.id],
      name: 'ChoreOccurrence_assignedResidentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.doneByResidentId],
      foreignColumns: [resident.id],
      name: 'ChoreOccurrence_doneByResidentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.completionId],
      foreignColumns: [taskCompletion.id],
      name: 'ChoreOccurrence_completionId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

export const CHORE_PAUSE_REASONS = ['AWAY', 'ILLNESS', 'EXEMPT'] as const
export type ChorePauseReason = (typeof CHORE_PAUSE_REASONS)[number]

export const chorePause = pgTable(
  'ChorePause',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    residentId: text().notNull(),
    housingUnitId: text().notNull(),
    /** First and last day away, inclusive (Zurich calendar days). */
    startsOn: date({ mode: 'string' }).notNull(),
    endsOn: date({ mode: 'string' }).notNull(),
    reason: text().$type<ChorePauseReason>().default('AWAY').notNull(),
    createdByResidentId: text(),
    createdByStaffId: text(),
    /** Ended early ("bin zurück"): `endsOn` is moved, this records when. */
    cancelledAt: timestamp({ precision: 3, mode: 'date' }),
  },
  (table) => [
    index('ChorePause_housingUnitId_idx').using('btree', table.housingUnitId.asc().nullsLast()),
    index('ChorePause_residentId_idx').using('btree', table.residentId.asc().nullsLast()),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'ChorePause_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.housingUnitId],
      foreignColumns: [housingUnit.id],
      name: 'ChorePause_housingUnitId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.createdByResidentId],
      foreignColumns: [resident.id],
      name: 'ChorePause_createdByResidentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.createdByStaffId],
      foreignColumns: [user.id],
      name: 'ChorePause_createdByStaffId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)

export const CHORE_CHANGE_KINDS = [
  'CREATED',
  'EDITED',
  'ARCHIVED',
  'SWAPPED',
  'EXEMPTED',
  'REASSIGNED',
] as const
export type ChoreChangeKind = (typeof CHORE_CHANGE_KINDS)[number]

export const choreChange = pgTable(
  'ChoreChange',
  {
    id: text().primaryKey().$defaultFn(createId).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    taskId: text().notNull(),
    housingUnitId: text().notNull(),
    kind: text().$type<ChoreChangeKind>().notNull(),
    /** `{ field: { from, to } }` for edits; `{ from, to }` person ids for swaps. */
    details: jsonb(),
    actorResidentId: text(),
    actorStaffId: text(),
  },
  (table) => [
    index('ChoreChange_taskId_createdAt_idx').using(
      'btree',
      table.taskId.asc().nullsLast(),
      table.createdAt.asc().nullsLast(),
    ),
    foreignKey({
      columns: [table.taskId],
      foreignColumns: [householdTask.id],
      name: 'ChoreChange_taskId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.housingUnitId],
      foreignColumns: [housingUnit.id],
      name: 'ChoreChange_housingUnitId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.actorResidentId],
      foreignColumns: [resident.id],
      name: 'ChoreChange_actorResidentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
    foreignKey({
      columns: [table.actorStaffId],
      foreignColumns: [user.id],
      name: 'ChoreChange_actorStaffId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)
