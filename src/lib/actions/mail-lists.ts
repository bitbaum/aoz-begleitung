'use server'

import { revalidatePath } from 'next/cache'
import { logger } from '@/lib/logger'
import { optIn, optOut } from '@/lib/notifications/deliver'
import { RESIDENT_LISTS } from '@/lib/notifications/lists'
import { getPortalResident } from '@/lib/portal-auth'

/** A client switches one kind of mail on or off for themselves. */
export async function setMyMailList(list: string, on: boolean): Promise<{ success: boolean }> {
  const me = await getPortalResident()
  const known = RESIDENT_LISTS.find((id) => id === list)
  if (!me || !known) return { success: false }
  try {
    await (on ? optIn : optOut)({ kind: 'resident', id: me.id }, known)
  } catch (error) {
    logger.errorWithCause('Switching a mail list failed', error, { list: known })
    return { success: false }
  }
  revalidatePath('/portal/profile')
  return { success: true }
}
