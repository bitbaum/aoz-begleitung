/**
 * The daily tandem reminders: the meeting tomorrow, and "how is it going?" on
 * the review date. Real world only; each goes out once per person and thing.
 */
import { and, eq, gt, isNotNull, isNull, lte } from 'drizzle-orm'
import { db, tandem, tandemPlan } from '@/lib/db'
import { residentIdInWorld } from '@/lib/simulation/world'
import { isoDay } from '@/lib/tandem/lifecycle'
import { checkInDue } from '@/lib/tandem/review'
import type { TandemSide } from '@/lib/tandem/plan'
import { notifyTandemEvent } from './tandem-events'

const SIDES: readonly TandemSide[] = ['CLIENT', 'VOLUNTEER']
const LOOK_AHEAD_MS = 36 * 60 * 60 * 1000

export async function sendTandemReminders(now: Date): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  const tell = async (...args: Parameters<typeof notifyTandemEvent>) => {
    const outcome = await notifyTandemEvent(...args)
    counts[outcome] = (counts[outcome] ?? 0) + 1
  }
  const running = and(eq(tandem.status, 'ACTIVE'), residentIdInWorld(null, tandem.residentId))

  const plans = await db
    .select({ id: tandemPlan.id, tandemId: tandemPlan.tandemId })
    .from(tandemPlan)
    .innerJoin(tandem, eq(tandem.id, tandemPlan.tandemId))
    .where(
      and(
        running,
        isNull(tandemPlan.closedAt),
        isNotNull(tandemPlan.confirmedAt),
        gt(tandemPlan.startsAt, now),
        lte(tandemPlan.startsAt, new Date(now.getTime() + LOOK_AHEAD_MS)),
      ),
    )
  for (const plan of plans)
    for (const side of SIDES) await tell(plan.tandemId, side, 'MEETING_TOMORROW', plan.id)

  const due = await db.query.tandem.findMany({
    where: and(running, lte(tandem.reviewOn, isoDay(now))),
    columns: { id: true, reviewOn: true },
    with: { checkIns: { columns: { party: true, answer: true, createdAt: true } } },
  })
  for (const row of due)
    for (const side of SIDES)
      if (checkInDue(row, row.checkIns, side, now))
        await tell(row.id, side, 'CHECK_IN', `${row.id}:${row.reviewOn}`)

  return counts
}
