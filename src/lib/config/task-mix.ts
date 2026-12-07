/**
 * Task mix — SSOT for what a shift at a place actually consists of.
 *
 * ## The case this exists for
 *
 * A client was sent to a trial in an elder-care home as "Begleitung" — company
 * for residents: talking, reading, walks — and was told there would be no food
 * service, no bed-making and no personal care. The badge on the first day said
 * "Begleitung und Pflege", and colleagues put food service at about 70% of the
 * shift. The trial ended after two days, on good terms, and then the argument
 * started: had the client given up too early, or been sent somewhere described
 * wrongly? Nobody could say, because the description of the work had only ever
 * been a sentence in a conversation.
 *
 * A listing is a contract of expectations. Stored as data, it can be read
 * before a trial, checked after one, and corrected for the next person.
 *
 * ## Rules held here
 *
 * - A task that is not mentioned is NOT KNOWN — never "not part of the work".
 *   Only an explicit `NONE` says that, because "no personal care" is a promise
 *   a client may decide on, and it must never be made by default. Same rule as
 *   the work-authorisation route on a listing.
 * - Shares are rough on purpose. Nobody knows that food service is 68%; a coach
 *   or an employer does know whether it is most of the shift or a little of it.
 *   A false precision would read as a measurement.
 * - The task list is configuration, not code: another domain (a student-job
 *   board, a prison workshop) replaces it without touching a component.
 *
 * @see docs/PRODUCT-STRATEGY.md §3.12
 */

import { z } from 'zod'

export const TASK_MIX_TASKS = [
  'COMPANIONSHIP',
  'PERSONAL_CARE',
  'FOOD_SERVICE',
  'KITCHEN',
  'CLEANING',
  'CUSTOMER_CONTACT',
  'OFFICE',
  'IT',
  'MANUAL_WORK',
  'OUTDOOR',
] as const
export type TaskMixTaskId = (typeof TASK_MIX_TASKS)[number]

/** Ordered from most of the shift to none of it — the order the card reads in. */
export const TASK_SHARES = ['MOST', 'SOME', 'LITTLE', 'NONE'] as const
export type TaskShareId = (typeof TASK_SHARES)[number]

export type TaskMix = Partial<Record<TaskMixTaskId, TaskShareId>>

/** Staff-side wording (the staff side is German). The portal reads i18n keys. */
export const TASK_MIX_TASK_LABELS: Record<TaskMixTaskId, string> = {
  COMPANIONSHIP: 'Gesellschaft leisten, Gespräche, Aktivitäten',
  PERSONAL_CARE: 'Körperpflege und Pflege',
  FOOD_SERVICE: 'Essen servieren, Service',
  KITCHEN: 'Küche',
  CLEANING: 'Reinigung, Betten machen',
  CUSTOMER_CONTACT: 'Kundenkontakt, Verkauf',
  OFFICE: 'Büro und Administration',
  IT: 'Computer und IT',
  MANUAL_WORK: 'Körperliche Arbeit, Lager, Handwerk',
  OUTDOOR: 'Arbeit draussen, Garten',
}

export const TASK_SHARE_LABELS: Record<TaskShareId, string> = {
  MOST: 'Grossteil der Zeit',
  SOME: 'Teilweise',
  LITTLE: 'Selten',
  NONE: 'Gar nicht',
}

/** The staff form's word for a task nobody has stated. */
export const TASK_SHARE_UNKNOWN_LABEL = 'Nicht bekannt'

export const TaskShareSchema = z.enum(TASK_SHARES)

/**
 * Form and AI-assistant field name for one task.
 *
 * Flat names, not a nested object, because a form posts flat fields and the
 * AI form assistant fills one field at a time — each task is a select it can
 * leave empty when the advert does not say.
 */
export function taskMixFieldName(task: TaskMixTaskId): `taskMix_${TaskMixTaskId}` {
  return `taskMix_${task}`
}

/**
 * The zod shape a listing form validates: one optional share per task.
 * Spread into `OpportunityFieldsSchema`, so the keys the form posts, the keys
 * the AI assistant fills and the keys the schema keeps are one list.
 */
export const TASK_MIX_FIELD_SHAPE = Object.fromEntries(
  TASK_MIX_TASKS.map((task) => [taskMixFieldName(task), TaskShareSchema.optional().nullable()]),
) as Record<`taskMix_${TaskMixTaskId}`, z.ZodNullable<z.ZodOptional<typeof TaskShareSchema>>>

/** What is stored: the stated tasks only, or null when nothing was stated. */
export function foldTaskMix(fields: Record<string, unknown>): TaskMix | null {
  const mix: TaskMix = {}
  for (const task of TASK_MIX_TASKS) {
    const parsed = TaskShareSchema.safeParse(fields[taskMixFieldName(task)])
    if (parsed.success) mix[task] = parsed.data
  }
  return Object.keys(mix).length > 0 ? mix : null
}

/** Read a stored value defensively — the column is JSON, not a type. */
export function readTaskMix(value: unknown): TaskMix | null {
  if (!value || typeof value !== 'object') return null
  return foldTaskMix(
    Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([task, share]) => [
        `taskMix_${task}`,
        share,
      ]),
    ),
  )
}

/** Stated tasks, most of the shift first — the order a reader needs them in. */
export function taskMixEntries(mix: TaskMix | null): { task: TaskMixTaskId; share: TaskShareId }[] {
  if (!mix) return []
  return TASK_MIX_TASKS.flatMap((task) => (mix[task] ? [{ task, share: mix[task] }] : [])).sort(
    (a, b) => TASK_SHARES.indexOf(a.share) - TASK_SHARES.indexOf(b.share),
  )
}
