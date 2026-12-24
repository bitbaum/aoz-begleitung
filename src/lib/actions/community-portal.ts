'use server'

import { BRAND } from '@/lib/config/brand'
import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { logAudit } from '@/lib/audit'
import { ACTIVITY_CATEGORY_VALUES } from '@/lib/config/activities'
import { createSuggestedActivity } from '@/lib/data/activities'
import { db, portalTourDismissal } from '@/lib/db'
import { logger } from '@/lib/logger'
import { getPortalResident } from '@/lib/portal-auth'

/**
 * Portal actions for S4: a client suggests a Freizeit offer (B13), and closes
 * the first-run tour (B14). Errors are CODES the page translates.
 */

export type SuggestState = { ok?: boolean; error?: string }

const suggestionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(3).max(1000),
  category: z.enum(ACTIVITY_CATEGORY_VALUES),
  cost: z.enum(['FREE', 'UNDER_10', 'DISCOUNT_CARD', 'PAID']),
  town: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v ? v : null)),
  website: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https?:\/\//.test(v)),
  schedule: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v ? v : null)),
})

/**
 * Lands as a DRAFT attributed to the client. Staff publish it on /activities,
 * which is the approval; until then nobody else sees it.
 */
export async function suggestActivity(
  _prev: SuggestState,
  formData: FormData,
): Promise<SuggestState> {
  const me = await getPortalResident()
  if (!me) return { ok: false, error: 'SIGNED_OUT' }
  const parsed = suggestionSchema.safeParse({
    title: formData.get('title')?.toString() ?? '',
    description: formData.get('description')?.toString() ?? '',
    category: formData.get('category')?.toString() ?? 'COMMUNITY',
    cost: formData.get('cost')?.toString() ?? 'FREE',
    town: formData.get('town')?.toString() || undefined,
    website: formData.get('website')?.toString() || undefined,
    schedule: formData.get('schedule')?.toString() || undefined,
  })
  if (!parsed.success) return { ok: false, error: 'INVALID' }
  try {
    const id = await createSuggestedActivity({ ...parsed.data, residentId: me.id })
    await logAudit({
      action: 'CREATE',
      entity: 'ACTIVITY',
      entityId: id,
      reason: `Vorschlag einer ${BRAND.clientTerm}`,
    })
  } catch (error) {
    logger.errorWithCause('Saving an activity suggestion failed', error, { residentId: me.id })
    return { ok: false, error: 'FAILED' }
  }
  revalidatePath('/activities')
  return { ok: true }
}

/** Remembered per resident, so the tour stays closed on every device. */
export async function dismissPortalTour(): Promise<void> {
  const me = await getPortalResident()
  if (!me) return
  await db.insert(portalTourDismissal).values({ residentId: me.id }).onConflictDoNothing()
  revalidatePath('/portal')
}

/** "Show me again" on the learning page. */
export async function replayPortalTour(): Promise<void> {
  const me = await getPortalResident()
  if (!me) return
  await db.delete(portalTourDismissal).where(eq(portalTourDismissal.residentId, me.id))
  revalidatePath('/portal')
}
