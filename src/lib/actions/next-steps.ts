'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/auth'
import { db, staffStepLater } from '@/lib/db'
import { LATER_DAYS } from '@/lib/next/later'
import { putOff } from '@/lib/next/put-off'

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
  await putOff(user.id, parsed.data.stepId, parsed.data.days)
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
