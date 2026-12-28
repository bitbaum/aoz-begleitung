/**
 * A personal link, used by somebody who is already signed in. Their session is
 * the proof of the account and the link is the proof of the access, so neither
 * a second password nor a second address is needed. (Signed out, the link goes
 * through AccountKit's claim instead.)
 */
import { eq } from 'drizzle-orm'
import { logAudit } from '@/lib/audit'
import { releaseClaimInvite, takeClaimInvite, type TakenClaim } from '@/lib/auth/claim-invites'
import { accountIdentity, db, resident, user } from '@/lib/db'
import { logger } from '@/lib/logger'
import { ensureSharedUser, linkIdentity } from './identity'
import { joinHeldFile } from './join-files'

export type TakeOver =
  { ok: true; side: TakenClaim['side'] } | { ok: false; reason: 'invalid' | 'taken' | 'failed' }

export async function takeOverWithLink(token: string, sharedUserId: string): Promise<TakeOver> {
  const taken = await takeClaimInvite(token)
  if (!taken) return { ok: false, reason: 'invalid' }
  try {
    const done =
      taken.side === 'staff'
        ? await takeStaffAccess(taken.actorId, sharedUserId)
        : await takeClientFile(taken.actorId, sharedUserId)
    if (!done) {
      await releaseClaimInvite(taken)
      return { ok: false, reason: 'taken' }
    }
  } catch (error) {
    await releaseClaimInvite(taken)
    logger.errorWithCause('Taking over with a link failed', error, { side: taken.side })
    return { ok: false, reason: 'failed' }
  }
  return { ok: true, side: taken.side }
}

async function heldBy(sharedUserId: string) {
  return db.query.accountIdentity.findFirst({
    where: eq(accountIdentity.sharedUserId, sharedUserId),
    columns: { staffId: true, residentId: true },
  })
}

async function takeClientFile(residentId: string, sharedUserId: string): Promise<boolean> {
  // They registered on their own before the link came: two files, one person.
  if (!(await joinHeldFile(sharedUserId, residentId))) return false
  await ensureSharedUser('resident', residentId)
  await linkIdentity('resident', residentId, sharedUserId)
  await db.update(resident).set({ isPlaceholder: false }).where(eq(resident.id, residentId))
  return true
}

/**
 * One account is one colleague. Somebody who is a colleague already keeps their
 * record, and everything filed under it: a link to the administration raises
 * that record, and the empty one behind the link is closed. Any other second
 * record is refused, because it could only take rights away or mix two people.
 */
async function takeStaffAccess(staffId: string, sharedUserId: string): Promise<boolean> {
  const held = (await heldBy(sharedUserId))?.staffId
  if (!held || held === staffId) {
    await ensureSharedUser('staff', staffId)
    await linkIdentity('staff', staffId, sharedUserId)
    return true
  }
  const offered = await db.query.user.findFirst({
    where: eq(user.id, staffId),
    columns: { scope: true, isSystemAdmin: true, isSimulated: true },
  })
  const mine = await db.query.user.findFirst({
    where: eq(user.id, held),
    columns: { scope: true, isSystemAdmin: true, isSimulated: true, active: true },
  })
  if (!offered?.isSystemAdmin || !mine?.active || offered.isSimulated || mine.isSimulated)
    return false
  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ scope: offered.scope, isSystemAdmin: true })
      .where(eq(user.id, held))
    await tx.update(user).set({ active: false }).where(eq(user.id, staffId))
  })
  await logAudit({
    action: 'UPDATE',
    entity: 'STAFF_USER',
    entityId: held,
    userId: held,
    reason: 'Administration mit persönlichem Link übernommen',
    changes: {
      from: { scope: mine.scope, isSystemAdmin: mine.isSystemAdmin },
      to: { scope: offered.scope, isSystemAdmin: true },
    },
  })
  return true
}
