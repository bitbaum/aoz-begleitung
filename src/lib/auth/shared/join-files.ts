/**
 * One person, two files: they registered on their own, and the team had opened
 * a file for them already. What they entered moves to the team's file, and
 * their own is closed, not deleted. Only a file they opened themselves and no
 * colleague has worked in is joined; anything else stays apart.
 */
import { and, eq, sql } from 'drizzle-orm'
import { logAudit } from '@/lib/audit'
import { accountIdentity, auditLog, careAssignment, db, placement, resident } from '@/lib/db'

/** What the history says about a file somebody opened by registering. */
export const OPENED_BY_THEMSELVES = 'Selbst registriert'

/** They follow the sign-in, not the file. */
const STAYS = ['AccountIdentity', 'ResidentClaimInvite']

async function joinOwnFile(ownId: string, teamId: string): Promise<boolean> {
  const [own, team, seat, home, opened] = await Promise.all([
    db.query.resident.findFirst({ where: eq(resident.id, ownId) }),
    db.query.resident.findFirst({ where: eq(resident.id, teamId) }),
    db.query.careAssignment.findFirst({
      where: eq(careAssignment.residentId, ownId),
      columns: { id: true },
    }),
    db.query.placement.findFirst({
      where: eq(placement.residentId, ownId),
      columns: { id: true },
    }),
    db.query.auditLog.findFirst({
      where: and(eq(auditLog.entityId, ownId), eq(auditLog.reason, OPENED_BY_THEMSELVES)),
      columns: { id: true },
    }),
  ])
  if (!opened || seat || home) return false
  if (!own || !team || own.isSimulated || team.isSimulated) return false

  await db.transaction(async (tx) => {
    // Every table that points at a client, read from the database itself: a
    // table added next year moves too.
    const { rows } = await tx.execute<{ name: string; col: string }>(sql`
      select c.relname as name, a.attname as col
      from pg_constraint k
      join pg_class c on c.oid = k.conrelid
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
      where k.contype = 'f' and k.confrelid = '"Resident"'::regclass`)
    for (const { name, col } of rows) {
      if (STAYS.includes(name)) continue
      const table = sql.identifier(name)
      const column = sql.identifier(col)
      const found = await tx.execute<{ at: string }>(
        sql`select ctid::text as at from ${table} where ${column} = ${ownId}`,
      )
      for (const { at } of found.rows) {
        // The team's file has this already (one profile, one goal of a kind):
        // the team's stands, theirs stays in the closed file.
        await tx
          .transaction((step) =>
            step.execute(sql`update ${table} set ${column} = ${teamId} where ctid = ${at}::tid`),
          )
          .catch(() => undefined)
      }
    }
    await tx
      .update(resident)
      .set({
        displayName: team.displayName ?? own.displayName,
        languages: team.languages?.length ? team.languages : own.languages,
        interests: team.interests.length ? team.interests : own.interests,
      })
      .where(eq(resident.id, teamId))
    await tx.update(resident).set({ status: 'EXITED' }).where(eq(resident.id, ownId))
    await tx
      .update(accountIdentity)
      .set({ residentId: null })
      .where(eq(accountIdentity.residentId, ownId))
  })
  await logAudit({
    action: 'UPDATE',
    entity: 'RESIDENT',
    entityId: teamId,
    reason: 'Selbst eröffnetes Dossier zusammengeführt',
    changes: { from: ownId },
  })
  return true
}

/** The team's file for somebody whose sign-in may already hold one they opened. */
export async function joinHeldFile(sharedUserId: string, teamId: string): Promise<boolean> {
  const held = await db.query.accountIdentity.findFirst({
    where: eq(accountIdentity.sharedUserId, sharedUserId),
    columns: { residentId: true },
  })
  const ownId = held?.residentId
  return !ownId || ownId === teamId || joinOwnFile(ownId, teamId)
}
