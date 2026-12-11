'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'

import { activity, activityInterest, ACTIVITY_INTEREST_STATUSES, db } from '@/lib/db'
import { logger } from '@/lib/logger'
import { getPortalResident } from '@/lib/portal-auth'

/**
 * «Ich komme» / «Interesse» on a published activity. Pressing the answer you
 * already gave takes it back — one button, no separate «withdraw».
 *
 * Only the signed-in client's own row is ever written; the activity must be
 * published, so a draft cannot be answered by guessing its id.
 */
export async function setActivityInterest(formData: FormData): Promise<void> {
  const me = await getPortalResident()
  if (!me) return

  const activityId = formData.get('activityId')?.toString() ?? ''
  const status = formData.get('status')?.toString() ?? ''
  if (!activityId || !(ACTIVITY_INTEREST_STATUSES as readonly string[]).includes(status)) return

  try {
    const target = await db.query.activity.findFirst({
      where: and(eq(activity.id, activityId), eq(activity.status, 'PUBLISHED')),
      columns: { id: true },
    })
    if (!target) return

    const existing = await db.query.activityInterest.findFirst({
      where: and(
        eq(activityInterest.residentId, me.id),
        eq(activityInterest.activityId, activityId),
      ),
      columns: { id: true, status: true },
    })
    if (existing?.status === status) {
      await db.delete(activityInterest).where(eq(activityInterest.id, existing.id))
    } else if (existing) {
      await db.update(activityInterest).set({ status }).where(eq(activityInterest.id, existing.id))
    } else {
      await db.insert(activityInterest).values({ residentId: me.id, activityId, status })
    }
  } catch (error) {
    logger.errorWithCause('Saving activity interest failed', error, { activityId })
    return
  }
  revalidatePath('/portal/agenda')
}
