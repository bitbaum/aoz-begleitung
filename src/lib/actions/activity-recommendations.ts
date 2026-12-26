'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'

import { logAudit } from '@/lib/audit'
import { requirePermission } from '@/lib/auth'
import { activity, activityRecommendation, db } from '@/lib/db'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { logger } from '@/lib/logger'
import { residentInWorld } from '@/lib/simulation/world'

type Answer = { success: boolean; error?: string }
const NOT_SAVED: Answer = { success: false, error: ERROR_MESSAGES.SAVE_ERROR }

/**
 * A member of staff recommends a published activity to one client — shown to
 * that client as «Empfohlen von <Name>». The client must be in the viewer's
 * world; the activity must be published. Recommending again only changes who
 * recommended it.
 */
export async function recommendActivity(formData: FormData): Promise<Answer> {
  const viewer = await requirePermission('activities:read')
  const residentId = formData.get('residentId')?.toString() ?? ''
  const activityId = formData.get('activityId')?.toString() ?? ''
  if (!residentId || !activityId) return NOT_SAVED
  if (!(await residentInWorld(viewer, residentId))) return NOT_SAVED

  try {
    const target = await db.query.activity.findFirst({
      where: and(eq(activity.id, activityId), eq(activity.status, 'PUBLISHED')),
      columns: { id: true },
    })
    if (!target) return NOT_SAVED
    await db
      .insert(activityRecommendation)
      .values({ residentId, activityId, recommendedById: viewer.id })
      .onConflictDoUpdate({
        target: [activityRecommendation.residentId, activityRecommendation.activityId],
        set: { recommendedById: viewer.id, createdAt: new Date() },
      })
  } catch (error) {
    logger.errorWithCause('Recommending an activity failed', error, { activityId })
    return NOT_SAVED
  }
  await logAudit({
    action: 'CREATE',
    entity: 'ACTIVITY_RECOMMENDATION',
    entityId: activityId,
    userId: viewer.id,
    changes: { residentId },
  })
  revalidatePath(`/residents/${residentId}`)
  revalidatePath('/portal/agenda')
  return { success: true }
}

/** Take a recommendation back. */
export async function withdrawRecommendation(formData: FormData): Promise<Answer> {
  const viewer = await requirePermission('activities:read')
  const residentId = formData.get('residentId')?.toString() ?? ''
  const activityId = formData.get('activityId')?.toString() ?? ''
  if (!residentId || !activityId) return NOT_SAVED
  if (!(await residentInWorld(viewer, residentId))) return NOT_SAVED

  try {
    await db
      .delete(activityRecommendation)
      .where(
        and(
          eq(activityRecommendation.residentId, residentId),
          eq(activityRecommendation.activityId, activityId),
        ),
      )
  } catch (error) {
    logger.errorWithCause('Withdrawing a recommendation failed', error, { activityId })
    return NOT_SAVED
  }
  await logAudit({
    action: 'DELETE',
    entity: 'ACTIVITY_RECOMMENDATION',
    entityId: activityId,
    userId: viewer.id,
    changes: { residentId },
  })
  revalidatePath(`/residents/${residentId}`)
  revalidatePath('/portal/agenda')
  return { success: true }
}
