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
 *   Only an explicit `NOT_INCLUDED` says that, because "no personal care" is a
 *   promise a client may decide on, and it must never be made by default. Same
 *   rule as the work-authorisation route on a listing.
 * - Three words, not shares. The first version had four rough shares (most /
 *   some / little / none) and George, reading it as a client, found it too
 *   rigid: nobody can say whether cleaning is "some" or "a little", and the
 *   difference invited an argument instead of a decision. What a person decides
 *   on is whether a task is the MAIN thing, is ALSO part of it, or is NOT part
 *   of it at all — so that is what is stored (2026-12-07). Rows stored with the
 *   old values are read through `LEGACY_TASK_SHARES`.
 * - The texture of a day lives beside it as free text («Ein typischer Tag»),
 *   because a list of tasks cannot say "mornings in the kitchen, afternoons
 *   with residents".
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

/** Ordered from the heart of the work to not part of it — the order the card reads in. */
export const TASK_SHARES = ['MAIN', 'ALSO', 'NOT_INCLUDED'] as const
export type TaskShareId = (typeof TASK_SHARES)[number]

/**
 * The four shares stored before 2026-12-07, mapped onto the three words.
 * SOME and LITTLE both meant "it is part of it, not the main thing".
 */
export const LEGACY_TASK_SHARES: Readonly<Record<string, TaskShareId>> = {
  MOST: 'MAIN',
  SOME: 'ALSO',
  LITTLE: 'ALSO',
  NONE: 'NOT_INCLUDED',
}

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
  MAIN: 'Hauptaufgabe',
  ALSO: 'Auch dabei',
  NOT_INCLUDED: 'Gehört nicht dazu',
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

/** One stored share, current or legacy, as today's value — or undefined. */
export function readTaskShare(share: unknown): TaskShareId | undefined {
  if (typeof share !== 'string') return undefined
  if ((TASK_SHARES as readonly string[]).includes(share)) return share as TaskShareId
  return LEGACY_TASK_SHARES[share]
}

/**
 * Read a stored value defensively — the column is JSON, not a type. Values
 * stored before the three-word change are mapped (`LEGACY_TASK_SHARES`), so a
 * listing written in November still shows what its coach said.
 */
export function readTaskMix(value: unknown): TaskMix | null {
  if (!value || typeof value !== 'object') return null
  return foldTaskMix(
    Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([task, share]) => [
        `taskMix_${task}`,
        readTaskShare(share),
      ]),
    ),
  )
}

/** Stated tasks, main ones first — the order a reader needs them in. */
export function taskMixEntries(mix: TaskMix | null): { task: TaskMixTaskId; share: TaskShareId }[] {
  if (!mix) return []
  return TASK_MIX_TASKS.flatMap((task) => (mix[task] ? [{ task, share: mix[task] }] : [])).sort(
    (a, b) => TASK_SHARES.indexOf(a.share) - TASK_SHARES.indexOf(b.share),
  )
}
