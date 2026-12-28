/**
 * A client file somebody opens for themselves: whoever registers, and an
 * administrator who wants to use the product as a client too. A NEW file only.
 * An existing one is reached through a personal link and nothing else.
 */
import { eq } from 'drizzle-orm'
import { logAudit } from '@/lib/audit'
import { generateResidentCode } from '@/lib/auth/code-generation'
import { DEFAULT_STATUSES } from '@/lib/config/thresholds'
import { accountIdentity, db, resident } from '@/lib/db'
import { linkIdentity } from './identity'
import { OPENED_BY_THEMSELVES } from './join-files'

/** Opens the client side of this sign-in, or keeps the one it has. */
export async function ensureOwnClientSide(
  sharedUserId: string,
  displayName: string,
  staffId: string | null = null,
): Promise<void> {
  const held = await db.query.accountIdentity.findFirst({
    where: eq(accountIdentity.sharedUserId, sharedUserId),
    columns: { residentId: true },
  })
  if (held?.residentId) return

  const [created] = await db
    .insert(resident)
    .values({
      code: generateResidentCode(),
      displayName,
      status: DEFAULT_STATUSES.resident,
      isSimulated: false,
    })
    .returning({ id: resident.id })
  try {
    await linkIdentity('resident', created.id, sharedUserId)
  } catch (error) {
    // Two taps at once: the other one won, and this file belongs to nobody.
    await db.delete(resident).where(eq(resident.id, created.id))
    throw error
  }
  await logAudit({
    action: 'CREATE',
    entity: 'RESIDENT',
    entityId: created.id,
    userId: staffId ?? undefined,
    reason: OPENED_BY_THEMSELVES,
  })
}
