'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requirePermission } from '@/lib/auth'
import { ensureOwnClientSide } from '@/lib/auth/shared/own-client'
import { getOwnAccount } from '@/lib/auth/shared/session'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { logger } from '@/lib/logger'

/**
 * An administrator opens a client side of their own, on the same sign-in:
 * whoever runs a small house also lives in it, and whoever runs the product
 * should use it as a client does. It is an ordinary client file, visible to
 * the team like any other.
 */
export async function openOwnClientSide(): Promise<{ success: boolean; error?: string }> {
  const me = await requirePermission('users:manage')
  // A borrowed view is somebody else's account; a persona already has a client to switch to.
  if (me.impersonatorId || me.isSimulated || !sharedAuthEnabled()) {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }
  const own = await getOwnAccount()
  if (!own) return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  try {
    await ensureOwnClientSide(own.sharedUserId, me.name, me.id)
  } catch (error) {
    logger.errorWithCause('Opening the own client side failed', error, { userId: me.id })
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }
  revalidatePath('/', 'layout')
  redirect('/portal')
}
