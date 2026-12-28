import { cache } from 'react'
import { and, eq, gt, lt } from 'drizzle-orm'
import { db, staffStepLater } from '@/lib/db'
import { startOfZurichDay } from '@/lib/utils/local-time'

/** Takes a step off somebody's list until the morning in `days` days. */
export async function putOff(userId: string, stepId: string, days: number): Promise<void> {
  const now = new Date()
  const until = startOfZurichDay(new Date(now.getTime() + days * 86_400_000))
  await db
    .delete(staffStepLater)
    .where(and(eq(staffStepLater.userId, userId), lt(staffStepLater.until, now)))
  await db
    .insert(staffStepLater)
    .values({ userId, stepId, until })
    .onConflictDoUpdate({ target: [staffStepLater.userId, staffStepLater.stepId], set: { until } })
}

/** What this colleague has put off, or has done and waits to hear about. */
export const stepsAtRest = cache(async (userId: string): Promise<ReadonlySet<string>> => {
  const rows = await db.query.staffStepLater.findMany({
    where: and(eq(staffStepLater.userId, userId), gt(staffStepLater.until, new Date())),
    columns: { stepId: true },
  })
  return new Set(rows.map((row) => row.stepId))
})
