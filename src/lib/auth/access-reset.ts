/**
 * «Zugang zurücksetzen»: somebody else holds this access, or its owner can no
 * longer open it (address lost, phone lost). Every way in is removed — password,
 * second factor, passkeys, linked providers, sessions, open links — and the
 * address goes back to a placeholder, so the person takes the profile over
 * again with a new personal link. The profile and its history are untouched.
 *
 * One login may carry two identities (a colleague who is also a client). Then
 * only the named one is moved to a fresh, empty login: whoever may reset a
 * client must never be able to end a colleague's access that way, nor the
 * reverse.
 *
 * The callers check permission and world: `resetColleagueAccess`
 * (lib/actions/office.ts) and `resetClientAccess` (lib/actions/residents.ts).
 */
import { createId } from '@paralleldrive/cuid2'
import { eq } from 'drizzle-orm'
import {
  account,
  accountIdentity,
  db,
  sharedAuthAccount,
  sharedAuthPasskey,
  sharedAuthSession,
  sharedAuthTwoFactor,
  sharedAuthUser,
  sharedAuthVerification,
} from '@/lib/db'
import { revokeClaimInvites, revokeResidentClaimInvites, type ClaimSide } from './claim-invites'

/** An address nobody can receive mail at, unique per login. */
export function placeholderAddress(sharedUserId: string): string {
  return `reset-${sharedUserId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@identity.invalid`
}

export async function resetAccess(side: ClaimSide, actorId: string): Promise<void> {
  const field = side === 'staff' ? 'staffId' : 'residentId'
  const otherField = side === 'staff' ? 'residentId' : 'staffId'
  const legacyColumn = side === 'staff' ? account.userId : account.residentId

  await db.transaction(async (tx) => {
    const mapped = await tx.query.accountIdentity.findFirst({
      where: eq(accountIdentity[field], actorId),
    })
    if (mapped?.[otherField]) {
      const fresh = `aoz-${side}:${actorId}:${createId()}`
      await tx
        .update(accountIdentity)
        .set({ [field]: null })
        .where(eq(accountIdentity.sharedUserId, mapped.sharedUserId))
      await tx
        .insert(sharedAuthUser)
        .values({ id: fresh, name: '', email: placeholderAddress(fresh) })
      await tx.insert(accountIdentity).values({ sharedUserId: fresh, [field]: actorId })
    } else if (mapped) {
      const id = mapped.sharedUserId
      await tx.delete(sharedAuthSession).where(eq(sharedAuthSession.userId, id))
      await tx.delete(sharedAuthPasskey).where(eq(sharedAuthPasskey.userId, id))
      await tx.delete(sharedAuthTwoFactor).where(eq(sharedAuthTwoFactor.userId, id))
      await tx.delete(sharedAuthAccount).where(eq(sharedAuthAccount.userId, id))
      // An open «Passwort vergessen» link carries the login's id: it must not
      // hand the access back to whoever reads the old mailbox.
      await tx.delete(sharedAuthVerification).where(eq(sharedAuthVerification.value, id))
      await tx
        .update(sharedAuthUser)
        .set({ email: placeholderAddress(id), emailVerified: false, twoFactorEnabled: false })
        .where(eq(sharedAuthUser.id, id))
    }

    // The earlier runtime's row, kept for a rollback: its password goes too.
    const legacy = await tx.query.account.findFirst({
      where: eq(legacyColumn, actorId),
      columns: { id: true, userId: true, residentId: true },
    })
    if (legacy) {
      const shared = side === 'staff' ? legacy.residentId : legacy.userId
      if (shared) {
        await tx
          .update(account)
          .set(side === 'staff' ? { userId: null } : { residentId: null })
          .where(eq(account.id, legacy.id))
      } else {
        await tx.delete(account).where(eq(account.id, legacy.id))
      }
    }
  })

  await (side === 'staff' ? revokeClaimInvites(actorId) : revokeResidentClaimInvites(actorId))
}
