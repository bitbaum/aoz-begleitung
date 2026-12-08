import { db, placement, resident } from '@/lib/db'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { monthStart, zurichDay } from './adapt'
import { proratedBalances } from './engine'
import { loadPlanInput } from './standing'
import type { ChoreBalanceRow } from '@/components/portal/ChoreBalanceSummary'

/**
 * Load the current month's contribution balance for one housing unit.
 *
 * The page and the JSON route both need this, and a balance that disagreed
 * between the two would be worse than no balance at all — so there is one
 * loader, not two queries that happen to look alike.
 *
 * WHY THE MONTH IS THE WINDOW. All-time totals let a long-resident housemate
 * coast for months on credit earned last year, and they make a newcomer look
 * permanently delinquent for having arrived late — neither is information
 * anyone can act on. A month is short enough to still be correctable and long
 * enough that one heavy week does not define you. It also matches the expense
 * statement, so both ledgers in the portal answer for the same period.
 */
export async function loadChoreBalances(housingUnitId: string): Promise<ChoreBalanceRow[]> {
  // The SAME numbers the fair turns are decided on (`engine/fairness.ts`):
  // this Zurich month's minutes, each job's share split among the people who
  // lived there and were not away that day. With nobody moving or away that is
  // exactly the even split; a newcomer starts at zero, a pause costs nothing.
  const today = zurichDay(new Date())
  const { input } = await loadPlanInput(db, housingUnitId, today)
  const balances = proratedBalances(input.done, input.stays, input.pauses)

  const members = await db
    .select({ id: resident.id, code: resident.code, displayName: resident.displayName })
    .from(placement)
    .innerJoin(resident, eq(placement.residentId, resident.id))
    .where(and(eq(placement.housingUnitId, housingUnitId), eq(placement.status, 'ACTIVE')))
    .orderBy(asc(resident.code))
  const memberIds = new Set(members.map((m) => m.id))

  // Who lived there this month or did something: current members first in
  // code order, then anyone who left (they hold minutes in the zero sum).
  const month = monthStart(today)
  const relevant = [...balances.values()].filter(
    (b) =>
      memberIds.has(b.personId) ||
      b.doneMinutes > 0 ||
      Math.abs(b.shareMinutes) > 0 ||
      input.stays.some((s) => s.personId === b.personId && (s.until === null || s.until >= month)),
  )
  const others = relevant.filter((b) => !memberIds.has(b.personId))
  const extraPeople = others.length
    ? await db
        .select({ id: resident.id, code: resident.code, displayName: resident.displayName })
        .from(resident)
        .where(
          inArray(
            resident.id,
            others.map((b) => b.personId),
          ),
        )
    : []
  const people = new Map([...members, ...extraPeople].map((p) => [p.id, p]))
  const ordered = [
    ...members.flatMap((m) => {
      const b = balances.get(m.id)
      return b ? [b] : [{ personId: m.id, doneMinutes: 0, shareMinutes: 0, balanceMinutes: 0 }]
    }),
    ...others.sort((a, b) => (a.personId < b.personId ? -1 : 1)),
  ]
  return ordered.map((b) => {
    const person = people.get(b.personId)
    return {
      residentId: b.personId,
      doneMinutes: b.doneMinutes,
      shareMinutes: b.shareMinutes,
      balanceMinutes: b.balanceMinutes,
      // A departed resident still holds minutes in the split; label them by id
      // tail rather than dropping the row, which would break the zero sum.
      code: person?.code ?? b.personId.slice(-6).toUpperCase(),
      displayName: person?.displayName ?? null,
    }
  })
}
