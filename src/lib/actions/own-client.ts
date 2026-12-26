'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { logAudit } from '@/lib/audit'
import { requirePermission } from '@/lib/auth'
import { generateResidentCode } from '@/lib/auth/code-generation'
import { linkIdentity } from '@/lib/auth/shared/identity'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { DEFAULT_STATUSES } from '@/lib/config/thresholds'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { accountIdentity, db, resident } from '@/lib/db'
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
  const mine = await db.query.accountIdentity.findFirst({
    where: eq(accountIdentity.staffId, me.id),
    columns: { sharedUserId: true, residentId: true },
  })
  if (!mine) return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }

  if (!mine.residentId) {
    const [created] = await db
      .insert(resident)
      .values({
        code: generateResidentCode(),
        displayName: me.name,
        status: DEFAULT_STATUSES.resident,
        isSimulated: false,
      })
      .returning({ id: resident.id })
    try {
      await linkIdentity('resident', created.id, mine.sharedUserId)
    } catch (error) {
      // Two taps at once: the other one won, and this file belongs to nobody.
      logger.errorWithCause('Linking the own client side failed', error, { userId: me.id })
      await db.delete(resident).where(eq(resident.id, created.id))
      return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
    }
    await logAudit({
      action: 'CREATE',
      entity: 'RESIDENT',
      entityId: created.id,
      userId: me.id,
      reason: 'Eigener Zugang auf der anderen Seite geöffnet',
    })
    revalidatePath('/', 'layout')
  }
  redirect('/portal')
}
