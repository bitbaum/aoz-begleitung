/**
 * Where a person's own mail goes: the CONFIRMED address on their account
 * (AccountKit's shared user mapped to the staff or resident identity). An unconfirmed or reserved `.invalid`
 * address gets nothing — a reminder about someone's permit must not reach a
 * mailbox nobody proved they own.
 *
 * Simulated people never receive email: the /demo world is invented, and
 * every lookup refuses a simulated identity before it reads an address.
 */
import { and, eq } from 'drizzle-orm'
import { isDeliverable } from '@bitbaum/accountkit/auth'
import { accountIdentity, db, resident, sharedAuthUser, user } from '@/lib/db'
import type { Subscriber } from './unsubscribe'

/** Pure: the address to use, or null. */
export function usableAddress(
  email: string | null | undefined,
  verified: boolean,
  simulated: boolean,
): string | null {
  if (simulated || !verified || !isDeliverable(email)) return null
  return email!.trim().toLowerCase()
}

async function isSimulated(subscriber: Subscriber): Promise<boolean | null> {
  if (subscriber.kind === 'staff') {
    const row = await db.query.user.findFirst({
      where: and(eq(user.id, subscriber.id), eq(user.active, true)),
      columns: { isSimulated: true },
    })
    return row ? row.isSimulated : null
  }
  const row = await db.query.resident.findFirst({
    where: eq(resident.id, subscriber.id),
    columns: { isSimulated: true },
  })
  return row ? row.isSimulated : null
}

export async function accountEmailFor(subscriber: Subscriber): Promise<string | null> {
  const simulated = await isSimulated(subscriber)
  // Unknown, deactivated or simulated: nobody to write to.
  if (simulated !== false) return null

  const mapped = await db.query.accountIdentity.findFirst({
    where: eq(
      subscriber.kind === 'staff' ? accountIdentity.staffId : accountIdentity.residentId,
      subscriber.id,
    ),
    columns: { sharedUserId: true },
  })
  if (!mapped) return null
  const login = await db.query.sharedAuthUser.findFirst({
    where: eq(sharedAuthUser.id, mapped.sharedUserId),
    columns: { email: true, emailVerified: true },
  })
  return usableAddress(login?.email, Boolean(login?.emailVerified), false)
}
