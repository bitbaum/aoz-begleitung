/**
 * AOZ's only domain credential since login codes were retired (2026-12): a
 * demo ticket from `/demo`, redeemed by AccountKit's `/sign-in/domain` for a
 * normal shared session as ONE simulated persona.
 *
 * Fails closed at every step: an old login code, a forged or expired ticket,
 * an unknown persona, or a persona row that is not `isSimulated` (a real
 * person whose code happens to match) all answer null. Real people never get
 * a persona door.
 */
import { and, eq } from 'drizzle-orm'
import { db, resident, user } from '@/lib/db'
import { bindSessionScope, ensureSharedUser, type IdentitySide } from '@/lib/auth/shared/identity'
import { personaOfTicket } from './demo-ticket'
import { personaByKey, personaCode } from './personas'

/** The simulated row a persona signs in as, or null. */
export async function personaActor(
  personaKey: string,
): Promise<{ side: IdentitySide; actorId: string } | null> {
  const persona = personaByKey(personaKey)
  if (!persona) return null
  const code = personaCode(persona)
  if (persona.side === 'staff') {
    const row = await db.query.user.findFirst({
      where: and(eq(user.code, code), eq(user.isSimulated, true), eq(user.active, true)),
      columns: { id: true },
    })
    return row ? { side: 'staff', actorId: row.id } : null
  }
  const row = await db.query.resident.findFirst({
    where: and(eq(resident.code, code), eq(resident.isSimulated, true)),
    columns: { id: true },
  })
  return row ? { side: 'resident', actorId: row.id } : null
}

export const demoDomainCredentials = {
  async verify(credential: string) {
    const personaKey = personaOfTicket(credential)
    if (!personaKey) return null
    const actor = await personaActor(personaKey)
    if (!actor) return null
    return {
      userId: await ensureSharedUser(actor.side, actor.actorId),
      // A persona session opens its own side only.
      bindSession: (sessionId: string) =>
        bindSessionScope(sessionId, { side: actor.side, impersonatorStaffId: null }),
    }
  },
}
