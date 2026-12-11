/**
 * The data behind "Wer ist dran" — one loader for the portal chores page, the
 * portal home and the staff pages, so the three never disagree about whose
 * turn it is. Reconciles the flat first (lazily: whoever looks brings it up
 * to date; the daily cron covers flats nobody opens).
 */
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { db, householdTask, resident } from '@/lib/db'
import { zurichDay } from './adapt'
import { loadCurrentPauses, loadRounds, reconcileFlatQuietly } from './standing'

export interface BoardPerson {
  id: string
  code: string
  displayName: string | null
}

export async function loadTurnBoard(housingUnitId: string, options: { taskId?: string } = {}) {
  await reconcileFlatQuietly(housingUnitId)
  const today = zurichDay(new Date())
  const [rounds, pauses] = await Promise.all([
    loadRounds(housingUnitId, { taskId: options.taskId }),
    loadCurrentPauses(housingUnitId),
  ])
  const taskIds = [...new Set(rounds.map((r) => r.taskId))]
  const personIds = [...new Set(pauses.map((p) => p.residentId))]
  const [tasks, people] = await Promise.all([
    taskIds.length
      ? db
          .select({ id: householdTask.id, title: householdTask.title })
          .from(householdTask)
          .where(inArray(householdTask.id, taskIds))
      : Promise.resolve([]),
    personIds.length
      ? db
          .select({ id: resident.id, code: resident.code, displayName: resident.displayName })
          .from(resident)
          .where(inArray(resident.id, personIds))
      : Promise.resolve([] as BoardPerson[]),
  ])
  const titles = new Map(tasks.map((t) => [t.id, t.title]))
  const byId = new Map(people.map((p) => [p.id, p]))
  return {
    today,
    rounds: rounds.map((r) => ({ ...r, taskTitle: titles.get(r.taskId) ?? '' })),
    pauses: pauses.flatMap((p) => {
      const person = byId.get(p.residentId)
      return person ? [{ ...p, person }] : []
    }),
  }
}

export interface PendingChore {
  /** The task id. */
  id: string
  title: string
  currentStatus: string
  /** Present when it is the viewer's turn on an open round. */
  turn?: { windowStart: string; dueDate: string; today: string }
}

/**
 * The portal home's "to do": the viewer's own open rounds that have started
 * (outstanding until done), then tasks of the flat that need a decision.
 */
export async function loadPendingChores(
  residentId: string,
  housingUnitId: string,
): Promise<PendingChore[]> {
  const board = await loadTurnBoard(housingUnitId)
  const mine: PendingChore[] = board.rounds
    .filter(
      (r) => r.status === 'OPEN' && r.assigned?.id === residentId && r.windowStart <= board.today,
    )
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
    .map((r) => ({
      id: r.taskId,
      title: r.taskTitle,
      currentStatus: 'IDLE',
      turn: { windowStart: r.windowStart, dueDate: r.dueDate, today: board.today },
    }))
  const attention = await db.query.householdTask.findMany({
    where: and(
      eq(householdTask.housingUnitId, housingUnitId),
      eq(householdTask.isCompleted, false),
      isNull(householdTask.archivedAt),
      inArray(householdTask.currentStatus, ['NEEDS_ATTENTION', 'REQUESTED']),
    ),
    columns: { id: true, title: true, currentStatus: true },
    orderBy: [desc(householdTask.updatedAt)],
    limit: DISPLAY_LIMITS.dashboardItems,
  })
  const seen = new Set(mine.map((m) => m.id))
  return [...mine, ...attention.filter((a) => !seen.has(a.id))]
}
