/**
 * A client without an e-mail address. Their personal link signs in the one
 * phone it is opened on, for half a year, and opens the client side only. No
 * password exists, so nothing can be guessed; a lost phone is answered by
 * «Zugang zurücksetzen» or by the next link, which signs the earlier phone out.
 */
import { eq } from 'drizzle-orm'
import { logAudit } from '@/lib/audit'
import {
  accessStates,
  peekClaimInvite,
  releaseClaimInvite,
  takeClaimInvite,
} from '@/lib/auth/claim-invites'
import { db, resident, sharedAuthSession } from '@/lib/db'
import { logger } from '@/lib/logger'
import { cookieFor } from './borrowed'
import { bindSessionScope, ensureSharedUser } from './identity'
import { sharedAuth } from './runtime'
import { writeSessionCookie } from './session'

const PHONE_SESSION_MS = 180 * 24 * 60 * 60 * 1000

export async function openWithLink(token: string): Promise<boolean> {
  // A colleague's link never opens this way: team access needs an account.
  if ((await peekClaimInvite(token))?.side !== 'resident') return false
  const taken = await takeClaimInvite(token)
  if (!taken) return false
  try {
    if ((await accessStates('resident', [taken.actorId]))(taken.actorId).claimed) {
      await releaseClaimInvite(taken)
      return false
    }
    const sharedUserId = await ensureSharedUser('resident', taken.actorId)
    await db.delete(sharedAuthSession).where(eq(sharedAuthSession.userId, sharedUserId))
    const ctx = await sharedAuth.getAuth().$context
    const session = await ctx.internalAdapter.createSession(sharedUserId)
    if (!session) throw new Error('No session')
    const expiresAt = new Date(Date.now() + PHONE_SESSION_MS)
    await bindSessionScope(session.id, { side: 'resident', impersonatorStaffId: null })
    await db
      .update(sharedAuthSession)
      .set({ expiresAt })
      .where(eq(sharedAuthSession.id, session.id))
    await db.update(resident).set({ isPlaceholder: false }).where(eq(resident.id, taken.actorId))
    await writeSessionCookie(await cookieFor(session.token, expiresAt))
  } catch (error) {
    await releaseClaimInvite(taken)
    logger.errorWithCause('Opening a client area with a link failed', error)
    return false
  }
  await logAudit({
    action: 'UPDATE',
    entity: 'RESIDENT',
    entityId: taken.actorId,
    reason: 'Mit persönlichem Link auf dem Handy geöffnet',
  })
  return true
}
