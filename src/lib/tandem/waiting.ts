/** What in their tandem waits on this client: their yes, a time, "did you meet?". */
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db, tandem, tandemPlan } from '@/lib/db'
import { planView, type OpenPlan } from './plan'
import { checkInDue, type CheckIn } from './review'

export function waitsOnClient(
  row: {
    status: string
    clientAgreedAt: Date | null
    reviewOn: string | null
    plans: OpenPlan[]
    checkIns: CheckIn[]
  },
  now: Date,
): boolean {
  if (row.status === 'PROPOSED') return row.clientAgreedAt === null
  if (row.status !== 'ACTIVE') return false
  const { kind } = planView(row.plans[0], 'CLIENT', now)
  return kind === 'ANSWER' || kind === 'HELD' || checkInDue(row, row.checkIns, 'CLIENT', now)
}

export async function tandemWaitingForClient(residentId: string, now: Date): Promise<number> {
  const rows = await db.query.tandem.findMany({
    where: and(eq(tandem.residentId, residentId), inArray(tandem.status, ['PROPOSED', 'ACTIVE'])),
    columns: { status: true, clientAgreedAt: true, reviewOn: true },
    with: {
      plans: { where: isNull(tandemPlan.closedAt) },
      checkIns: { columns: { party: true, answer: true, createdAt: true } },
    },
  })
  return rows.filter((row) => waitsOnClient(row, now)).length
}
