'use server'

import { and, eq, lt } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth'
import { db, staffStepLater } from '@/lib/db'
import { LATER_DAYS } from '@/lib/next/later'
import { startOfZurichDay } from '@/lib/utils/local-time'

const stepId = z.string().min(3).max(200)
const laterSchema = z.object({
  stepId,
  days: z.coerce.number().refine((days) => LATER_DAYS.some((choice) => choice.days === days)),
})

/** «Später»: the step leaves the list and returns by itself on that morning. */
export async function putStepOff(formData: FormData): Promise<void> {
  const user = await getCurrentUser()
  const parsed = laterSchema.safeParse(Object.fromEntries(formData))
  if (!user || !parsed.success) return
  const now = new Date()
  const until = startOfZurichDay(new Date(now.getTime() + parsed.data.days * 86_400_000))
  await db
    .delete(staffStepLater)
    .where(and(eq(staffStepLater.userId, user.id), lt(staffStepLater.until, now)))
  await db
    .insert(staffStepLater)
    .values({ userId: user.id, stepId: parsed.data.stepId, until })
    .onConflictDoUpdate({
      target: [staffStepLater.userId, staffStepLater.stepId],
      set: { until },
    })
  revalidatePath('/')
}

/** Back on today's list. */
export async function takeStepBack(formData: FormData): Promise<void> {
  const user = await getCurrentUser()
  const parsed = stepId.safeParse(formData.get('stepId'))
  if (!user || !parsed.success) return
  await db
    .delete(staffStepLater)
    .where(and(eq(staffStepLater.userId, user.id), eq(staffStepLater.stepId, parsed.data)))
  revalidatePath('/')
}
