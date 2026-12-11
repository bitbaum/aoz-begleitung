/**
 * What a standing-task edit, a pause and a swap answer may contain. One schema
 * for the portal and the staff routes — two would drift.
 */
import { z } from 'zod'
import { isISODate } from '@bitbaum/whenkit'
import { HouseholdTaskCategorySchema, HouseholdTaskPrioritySchema } from '@/lib/validation/schemas'
import { CHORE_PAUSE_REASONS } from '@/lib/db/schema-chores'
import { MAX_GRACE_DAYS } from './adapt'
import { parseFrequency, type Frequency } from './engine'

/** A frequency as posted: an object, or its JSON (a FormData hidden field). */
export const frequencySchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value
    if (value.trim() === '') return null
    try {
      return JSON.parse(value)
    } catch {
      return undefined
    }
  },
  z.unknown().transform((value, ctx): Frequency | null => {
    if (value === null) return null
    const parsed = parseFrequency(value)
    if (!parsed) {
      ctx.addIssue({ code: 'custom', message: 'Ungültiger Zeitplan' })
      return z.NEVER
    }
    return parsed
  }),
)

/** Read the optional `frequency` field of a create form. */
export function frequencyFromForm(formData: FormData): Frequency | null | 'invalid' {
  const raw = formData.get('frequency')
  if (raw === null || raw === '') return null
  const parsed = frequencySchema.safeParse(raw)
  return parsed.success ? parsed.data : 'invalid'
}

const checklistSchema = z.preprocess(
  (value) =>
    typeof value === 'string'
      ? value
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      : value,
  z.array(z.string().trim().min(1).max(120)).max(20),
)

export const taskEditSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).nullable(),
    instructions: z.string().max(2000).nullable(),
    checklist: checklistSchema,
    category: HouseholdTaskCategorySchema,
    priority: HouseholdTaskPrioritySchema,
    estimatedMinutes: z.coerce.number().int().positive().max(480).nullable(),
    frequency: frequencySchema,
    /** The people who take part — stored as the complement (`excludedResidentIds`). */
    participantIds: z.array(z.string().min(1).max(64)).max(30),
    graceDays: z.coerce.number().int().min(0).max(MAX_GRACE_DAYS).nullable(),
  })
  .partial()
  .strict()

export type TaskEdit = z.infer<typeof taskEditSchema>

export const pauseSchema = z
  .object({
    residentId: z.string().min(1).max(64).optional(),
    startsOn: z.string().refine(isISODate),
    endsOn: z.string().refine(isISODate),
    reason: z.enum(CHORE_PAUSE_REASONS).default('AWAY'),
  })
  .refine((p) => p.startsOn <= p.endsOn, { message: 'Ende vor Beginn' })

export const swapAnswerSchema = z.object({ answer: z.enum(['accept', 'decline']) })
