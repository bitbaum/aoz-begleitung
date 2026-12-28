/**
 * Career profile tables (stream S2). Re-exported from `schema.ts`.
 *
 * One row per resident, owned by the client. The lists are JSON because the
 * profile is edited and read as one document, and every entry is validated by
 * `CareerProfileInputSchema` on write and read defensively on the way out
 * (`readCareerProfile`). Same conventions as schema.ts: PascalCase table,
 * camelCase columns, TIMESTAMP(3), app-side ids and updatedAt.
 *
 * @see lib/config/career.ts — what each field means and the rules it keeps.
 */

import { sql } from 'drizzle-orm'
import {
  boolean,
  date,
  foreignKey,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'
import type {
  CareerEducation,
  CareerExperience,
  CareerLanguage,
  DrivingLicenceCategoryId,
} from '../config/career'
import type { TaskMixTaskId } from '../config/task-mix'
import { resident, user } from './schema'

/**
 * How much help the client asks for with the search. Named apart from
 * `SupportLevel` (the staff-set check-in interval) on purpose: one is a
 * request the client makes, the other a schedule staff keep.
 */
export const careerSupportLevel = pgEnum('CareerSupportLevel', [
  'WITH_A_COACH',
  'WITH_A_CHECK',
  'ON_MY_OWN',
])

export const careerProfile = pgTable(
  'CareerProfile',
  {
    residentId: text().primaryKey().notNull(),
    createdAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'date' })
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date())
      .notNull(),
    headline: text(),
    summary: text(),
    goalTasks: jsonb().$type<TaskMixTaskId[]>().default([]).notNull(),
    goalRoles: jsonb().$type<string[]>().default([]).notNull(),
    skills: jsonb().$type<string[]>().default([]).notNull(),
    languages: jsonb().$type<CareerLanguage[]>().default([]).notNull(),
    experience: jsonb().$type<CareerExperience[]>().default([]).notNull(),
    education: jsonb().$type<CareerEducation[]>().default([]).notNull(),
    drivingLicences: jsonb().$type<DrivingLicenceCategoryId[]>().default([]).notNull(),
    hoursPerWeek: integer(),
    availableFrom: date({ mode: 'string' }),
    supportLevel: careerSupportLevel().default('WITH_A_COACH').notNull(),
    /** "My coaches may see my career profile and CV". Default on; the client can turn it off. */
    shareWithCoaches: boolean().default(true).notNull(),
    /**
     * F4: "my flatmates may see my headline and skills". Default OFF — a
     * flatmate is not a coach, and nobody chose them.
     */
    shareWithHousemates: boolean().default(false).notNull(),
    /** Name and contact as the client wants them on a CV — typed for the CV, copied from nowhere. */
    cvName: text(),
    cvEmail: text(),
    cvPhone: text(),
    cvPlace: text(),
    /** The profile photo goes on a generated CV only when the client says so. */
    cvIncludePhoto: boolean().default(false).notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'CareerProfile_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
)

/**
 * What a client has worked through on the way to a job (`config/readiness.ts`).
 * A tick is theirs or their coach's; there is no score and no verdict.
 */
export const workPreparation = pgTable(
  'WorkPreparation',
  {
    residentId: text().notNull(),
    topic: text().notNull(),
    doneAt: timestamp({ precision: 3, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    /** Null when the client ticked it themselves. */
    byUserId: text(),
    /** The client's own words: the answer they practised. */
    note: text(),
  },
  (table) => [
    primaryKey({ columns: [table.residentId, table.topic], name: 'WorkPreparation_pkey' }),
    foreignKey({
      columns: [table.residentId],
      foreignColumns: [resident.id],
      name: 'WorkPreparation_residentId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    foreignKey({
      columns: [table.byUserId],
      foreignColumns: [user.id],
      name: 'WorkPreparation_byUserId_fkey',
    })
      .onUpdate('cascade')
      .onDelete('set null'),
  ],
)
