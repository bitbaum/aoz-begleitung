import { and, eq, sql } from 'drizzle-orm'
import { db, workPreparation } from '@/lib/db'
import type { Preparation } from './readiness'

/** Rows only; who may read or write is decided by the caller. */
export async function loadPreparation(residentId: string): Promise<Preparation[]> {
  return db.query.workPreparation.findMany({
    where: eq(workPreparation.residentId, residentId),
    columns: { topic: true, doneAt: true, note: true, byUserId: true },
  })
}

export async function savePreparation(row: {
  residentId: string
  topic: string
  note?: string | null
  byUserId?: string | null
}): Promise<void> {
  const values = { note: null, byUserId: null, ...row, doneAt: new Date() }
  await db
    .insert(workPreparation)
    .values(values)
    .onConflictDoUpdate({
      target: [workPreparation.residentId, workPreparation.topic],
      set: values,
    })
}

export async function removePreparation(residentId: string, topic: string): Promise<void> {
  await db
    .delete(workPreparation)
    .where(and(eq(workPreparation.residentId, residentId), eq(workPreparation.topic, topic)))
}

/** In SQL: asked for a look at the CV, and nobody has looked since. `cvWaits`. */
export const cvLookOpen = (residentId: unknown) => sql`exists (
  select 1 from ${workPreparation} asked
  where asked."residentId" = ${residentId} and asked.topic = 'cv:asked'
    and not exists (
      select 1 from ${workPreparation} seen
      where seen."residentId" = asked."residentId" and seen.topic = 'cv:seen'
        and seen."doneAt" >= asked."doneAt"
    )
)`
