'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'

import { ACTIVITY_CATEGORY_VALUES } from '@/lib/config/activities'
import { db, resident } from '@/lib/db'
import { logger } from '@/lib/logger'
import { getPortalResident } from '@/lib/portal-auth'

/**
 * A client's own free-time interests, ticked on the agenda. Only known
 * categories are kept; the row is the signed-in client's own.
 */
export async function saveInterests(formData: FormData): Promise<void> {
  const me = await getPortalResident()
  if (!me) return
  const ticked = formData.getAll('interest').map(String)
  const interests = ACTIVITY_CATEGORY_VALUES.filter((value) => ticked.includes(value))
  try {
    await db.update(resident).set({ interests }).where(eq(resident.id, me.id))
  } catch (error) {
    logger.errorWithCause('Saving interests failed', error)
    return
  }
  revalidatePath('/portal/agenda')
}
