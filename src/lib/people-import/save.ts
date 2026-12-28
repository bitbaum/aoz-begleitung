import { eq } from 'drizzle-orm'
import type { AuthUser } from '@/lib/auth'
import { generateResidentCode } from '@/lib/auth/code-generation'
import { attachInvitedEmail } from '@/lib/auth/shared/identity'
import { DEFAULT_STATUSES } from '@/lib/config/thresholds'
import { auditLog, careAssignment, db, resident } from '@/lib/db'
import { logger } from '@/lib/logger'
import { viewerWorld } from '@/lib/simulation/world'
import type { PlannedPerson } from './plan'

const CHUNK = 500

/** Carries a plan out, all of it or nothing. Returns the files it opened or filled. */
export async function savePeople(
  viewer: AuthUser,
  plan: readonly PlannedPerson[],
  options: { sameNameToo: boolean },
): Promise<{ created: number; filled: number; residentIds: string[] }> {
  const added = plan.filter(
    ({ kind }) => kind === 'new' || (options.sameNameToo && kind === 'sameName'),
  )
  const filled = plan.filter(({ kind }) => kind === 'fill')
  const idOf = new Map<PlannedPerson, string>(filled.map((person) => [person, person.residentId!]))

  await db.transaction(async (tx) => {
    for (let at = 0; at < added.length; at += CHUNK) {
      const part = added.slice(at, at + CHUNK)
      const rows = await tx
        .insert(resident)
        .values(
          part.map((person) => ({
            ...person.values,
            code: person.code ?? generateResidentCode(),
            status: DEFAULT_STATUSES.resident,
            isSimulated: viewerWorld(viewer),
          })),
        )
        .returning({ id: resident.id })
      part.forEach((person, index) => idOf.set(person, rows[index].id))
    }
    for (const person of filled) {
      if (Object.keys(person.values).length > 0)
        await tx.update(resident).set(person.values).where(eq(resident.id, person.residentId!))
    }
    const seats = [...idOf].flatMap(([person, residentId]) =>
      person.seats.map((seat) => ({ ...seat, residentId })),
    )
    for (let at = 0; at < seats.length; at += CHUNK) {
      await tx
        .insert(careAssignment)
        .values(seats.slice(at, at + CHUNK))
        .onConflictDoNothing()
    }
    const entries = [...idOf].map(([person, entityId]) => ({
      action: person.kind === 'fill' ? 'UPDATE' : 'CREATE',
      entity: 'RESIDENT',
      entityId,
      userId: viewer.id,
      changes: { source: 'LIST_IMPORT', fields: Object.keys(person.values) },
    }))
    for (let at = 0; at < entries.length; at += CHUNK)
      await tx.insert(auditLog).values(entries.slice(at, at + CHUNK))
  })

  // After the files stand: an address that cannot be put on must not undo them.
  for (const [person, residentId] of idOf) {
    if (!person.invite) continue
    await attachInvitedEmail('resident', residentId, person.invite).catch((error) =>
      logger.errorWithCause('Address of an imported person not kept', error, { residentId }),
    )
  }
  return { created: added.length, filled: filled.length, residentIds: [...idOf.values()] }
}
