/**
 * «Ich habe etwas gefunden» and the partner door — the pure half.
 *
 * Two new ways a listing enters the board besides a coach typing it: a client
 * brings one (a link, pasted text or a photo of a notice), or a partner
 * organisation posts one through its link. Both land as a DRAFT the right desk
 * reviews; neither can publish, and neither can state the work-permit route —
 * that stays the coach's decision (`permitRequirementIsStated`).
 *
 * I/O lives in `extract.ts` (the AI call) and `lib/actions/board.ts`.
 */

import { isJobDeskKind, OPPORTUNITY_KINDS } from '@/lib/config/opportunities'
import { OpportunityFieldsSchema } from '@/lib/validation/schemas'
import { foldTaskMix, TASK_MIX_TASKS, taskMixFieldName } from '@/lib/config/task-mix'

/** Longest pasted text accepted from a client. A notice, not a novel. */
export const FOUND_TEXT_MAX = 4000
export const FOUND_URL_MAX = 500
/** A phone photo of a notice, compressed by the browser or not. */
export const FOUND_PHOTO_MAX_BYTES = 6 * 1024 * 1024
export const FOUND_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type FoundInputProblem = 'EMPTY' | 'BAD_URL' | 'TOO_LONG' | 'PHOTO_TOO_LARGE' | 'PHOTO_TYPE'

export interface FoundInput {
  url: string
  text: string
  photo: { size: number; type: string } | null
}

/** Why a client's find cannot be taken as it is, or null when it can. */
export function foundInputProblem(input: FoundInput): FoundInputProblem | null {
  const url = input.url.trim()
  const text = input.text.trim()
  if (!url && !text && !input.photo) return 'EMPTY'
  if (url && !isHttpUrl(url)) return 'BAD_URL'
  if (text.length > FOUND_TEXT_MAX || url.length > FOUND_URL_MAX) return 'TOO_LONG'
  if (input.photo) {
    if (input.photo.size > FOUND_PHOTO_MAX_BYTES) return 'PHOTO_TOO_LARGE'
    if (!(FOUND_PHOTO_TYPES as readonly string[]).includes(input.photo.type)) return 'PHOTO_TYPE'
  }
  return null
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

/** Which desk reviews a listing of this kind. Same split as the boards. */
export type ReviewDesk = 'job' | 'volunteering'

export function reviewDeskFor(kind: string): ReviewDesk {
  return isJobDeskKind(kind) ? 'job' : 'volunteering'
}

/** Staff-side placeholders for what nobody stated. Drafts are staff-only. */
export const DRAFT_PLACEHOLDERS = {
  title: 'Gemeldeter Platz — Titel ergänzen',
  organisation: 'Organisation ergänzen',
  description: 'Beschreibung ergänzen (siehe Link, Text oder Foto der Meldung).',
} as const

/**
 * The listing columns a draft gets from whatever the assistant (or a partner's
 * form) produced.
 *
 * Every field is validated on its own against the listing schema and DROPPED
 * when it does not pass, rather than failing the whole find: a client's
 * report must never be lost because a model wrote "ca. 20" into the hours.
 * Three things are forced, whatever came in:
 *  - status DRAFT — publishing is a person's decision;
 *  - permitRequirement NONE — for work that reads as UNSTATED and blocks
 *    publishing until the coach states the route;
 *  - takenAt is never set here.
 */
export function draftListingColumns(
  values: Record<string, unknown>,
  extras: { sourceUrl?: string | null; sourceText?: string | null } = {},
) {
  const shape = OpportunityFieldsSchema.shape as Record<
    string,
    { safeParse: (v: unknown) => { success: boolean; data?: unknown } }
  >
  const kept: Record<string, unknown> = {}
  for (const [name, schema] of Object.entries(shape)) {
    // The directory link is a staff decision, never taken from a find.
    if (name === 'status' || name === 'permitRequirement' || name === 'directoryEntryId') continue
    const raw = values[name]
    if (raw === null || raw === undefined || raw === '') continue
    // The schema reads form posts, which are strings.
    const parsed = schema.safeParse(typeof raw === 'number' ? String(raw) : raw)
    if (parsed.success && parsed.data !== null && parsed.data !== undefined) {
      kept[name] = parsed.data
    }
  }

  const kind =
    typeof kept.kind === 'string' && (OPPORTUNITY_KINDS as readonly string[]).includes(kept.kind)
      ? (kept.kind as (typeof OPPORTUNITY_KINDS)[number])
      : // Unknown kind: most finds are jobs, and the job desk is the one that
        // checks the permit route. The coach changes it in one select.
        'EMPLOYMENT'

  const taskMix = foldTaskMix(kept)
  for (const task of TASK_MIX_TASKS) delete kept[taskMixFieldName(task)]

  const pastedText = extras.sourceText?.trim()
  return {
    ...kept,
    kind,
    title: (kept.title as string | undefined) ?? DRAFT_PLACEHOLDERS.title,
    organisation: (kept.organisation as string | undefined) ?? DRAFT_PLACEHOLDERS.organisation,
    description:
      (kept.description as string | undefined) ??
      (pastedText ? pastedText.slice(0, 2000) : DRAFT_PLACEHOLDERS.description),
    website:
      (kept.website as string | undefined) ??
      (extras.sourceUrl && isHttpUrl(extras.sourceUrl) ? extras.sourceUrl : null),
    taskMix,
    status: 'DRAFT' as const,
    permitRequirement: 'NONE' as const,
  }
}

/** What the assistant is given: the client's words and, if any, the link. */
export function extractionInstruction(input: { url: string; text: string }): string {
  return [
    input.text.trim(),
    input.url.trim() ? `Quelle (Link, von der Person gemeldet): ${input.url.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}
