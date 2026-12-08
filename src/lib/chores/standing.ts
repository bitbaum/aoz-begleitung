/**
 * Standing tasks in AOZ: the adapter between the database and the pure engine
 * (`./engine`). The ONLY writer of ChoreOccurrence rows.
 *
 * `reconcileFlat` loads a flat's state, asks `planFlat` what should change and
 * applies the actions in one transaction under a per-flat advisory lock, so a
 * page view, a completion and the daily cron reconciling the same flat at the
 * same moment serialise instead of racing. It converges, so calling it again
 * is a no-op — that is what lets three call sites share it:
 *
 *   - the chores page and the portal home (lazily, when someone looks);
 *   - completing, swapping, exempting, pausing and editing (right after);
 *   - the daily cron (`/api/cron/notifications`), for flats nobody opened.
 *
 * Worlds: a flat's rounds only ever reference people with a placement in that
 * flat, so a simulated flat's rounds are simulated people's and a real one's
 * real — nothing here crosses. Mail goes through `deliverPersonal`, which
 * refuses simulated people a second time.
 */
import { and, desc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm'
import {
  choreChange,
  chorePause,
  choreOccurrence,
  db,
  householdTask,
  moveInChecklistItem,
  placement,
  resident,
  taskCompletion,
  type ChoreChangeKind,
} from '@/lib/db'
import {
  contributionsFrom,
  monthStart,
  pausesFrom,
  planTasksFrom,
  staysFrom,
  turnsFrom,
  zurichDay,
  completionFulfils,
} from './adapt'
import { addDays } from '@bitbaum/whenkit'
import { planFlat, type PlanAction, type PlanInput } from './engine'
import { MOVE_IN_WINDOW_DAYS } from '@/lib/config/move-in'

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Reader = typeof db | Tx

/** How far back rounds feed the tie-break ("who had it last"). */
const TURN_HISTORY_DAYS = 120
/** How far back a stay or pause can matter (this month + a margin). */
const STATE_LOOKBACK_DAYS = 62

export interface ChangeActor {
  residentId?: string | null
  staffId?: string | null
}

export async function recordChange(
  reader: Reader,
  row: {
    taskId: string
    housingUnitId: string
    kind: ChoreChangeKind
    details?: unknown
    actor: ChangeActor
  },
): Promise<void> {
  await reader.insert(choreChange).values({
    taskId: row.taskId,
    housingUnitId: row.housingUnitId,
    kind: row.kind,
    details: row.details ?? null,
    actorResidentId: row.actor.residentId ?? null,
    actorStaffId: row.actor.staffId ?? null,
  })
}

/** Everything the engine needs about one flat, as of `today`. */
export async function loadPlanInput(
  reader: Reader,
  housingUnitId: string,
  today: string,
): Promise<{ input: PlanInput; taskUnit: Map<string, string> }> {
  const since = new Date(`${addDays(today, -STATE_LOOKBACK_DAYS)}T00:00:00Z`)
  const historyFrom = addDays(today, -TURN_HISTORY_DAYS)
  const fromMonth = new Date(`${addDays(monthStart(today), -1)}T00:00:00Z`)

  const [tasks, placements, pauses, completions] = await Promise.all([
    reader
      .select({
        id: householdTask.id,
        frequency: householdTask.frequency,
        archivedAt: householdTask.archivedAt,
        isCompleted: householdTask.isCompleted,
        graceDays: householdTask.graceDays,
        estimatedMinutes: householdTask.estimatedMinutes,
        excludedResidentIds: householdTask.excludedResidentIds,
      })
      .from(householdTask)
      .where(eq(householdTask.housingUnitId, housingUnitId)),
    reader
      .select({
        residentId: placement.residentId,
        startDate: placement.startDate,
        endDate: placement.endDate,
        status: placement.status,
        updatedAt: placement.updatedAt,
        isPlaceholder: resident.isPlaceholder,
      })
      .from(placement)
      .innerJoin(resident, eq(placement.residentId, resident.id))
      .where(
        and(
          eq(placement.housingUnitId, housingUnitId),
          or(
            eq(placement.status, 'ACTIVE'),
            gte(placement.endDate, since),
            gte(placement.updatedAt, since),
          ),
        ),
      ),
    reader
      .select({
        residentId: chorePause.residentId,
        startsOn: chorePause.startsOn,
        endsOn: chorePause.endsOn,
      })
      .from(chorePause)
      .where(
        and(
          eq(chorePause.housingUnitId, housingUnitId),
          gte(chorePause.endsOn, addDays(today, -STATE_LOOKBACK_DAYS)),
        ),
      ),
    reader
      .select({
        completedById: taskCompletion.completedById,
        completedAt: taskCompletion.completedAt,
        durationMinutes: taskCompletion.durationMinutes,
        taskEstimatedMinutes: householdTask.estimatedMinutes,
      })
      .from(taskCompletion)
      .innerJoin(householdTask, eq(taskCompletion.taskId, householdTask.id))
      .where(
        and(
          eq(householdTask.housingUnitId, housingUnitId),
          gte(taskCompletion.completedAt, fromMonth),
        ),
      ),
  ])

  const occurrences = tasks.length
    ? await reader
        .select({
          id: choreOccurrence.id,
          taskId: choreOccurrence.taskId,
          windowStart: choreOccurrence.windowStart,
          dueDate: choreOccurrence.dueDate,
          status: choreOccurrence.status,
          assignedResidentId: choreOccurrence.assignedResidentId,
          doneByResidentId: choreOccurrence.doneByResidentId,
          exemptResidentIds: choreOccurrence.exemptResidentIds,
        })
        .from(choreOccurrence)
        .where(
          and(
            eq(choreOccurrence.housingUnitId, housingUnitId),
            or(eq(choreOccurrence.status, 'OPEN'), gte(choreOccurrence.dueDate, historyFrom)),
          ),
        )
    : []

  // The fairness window is this Zurich month — the same window as the balance card.
  const month = monthStart(today)
  const done = contributionsFrom(completions).filter((c) => c.day >= month)

  return {
    input: {
      today,
      tasks: planTasksFrom(tasks, occurrences),
      stays: staysFrom(placements),
      pauses: pausesFrom(pauses),
      done,
      turns: turnsFrom(occurrences),
    },
    taskUnit: new Map(tasks.map((t) => [t.id, housingUnitId])),
  }
}

async function applyActions(
  tx: Tx,
  housingUnitId: string,
  actions: readonly PlanAction[],
  now: Date,
): Promise<void> {
  for (const action of actions) {
    switch (action.type) {
      case 'cancel':
      case 'miss':
        await tx
          .update(choreOccurrence)
          .set({ status: action.type === 'cancel' ? 'CANCELLED' : 'MISSED', closedAt: now })
          .where(and(eq(choreOccurrence.id, action.roundId), eq(choreOccurrence.status, 'OPEN')))
        break
      case 'reassign': {
        const [before] = await tx
          .select({ assignedResidentId: choreOccurrence.assignedResidentId })
          .from(choreOccurrence)
          .where(eq(choreOccurrence.id, action.roundId))
        await tx
          .update(choreOccurrence)
          .set({ assignedResidentId: action.personId, assignReason: action.reason })
          .where(and(eq(choreOccurrence.id, action.roundId), eq(choreOccurrence.status, 'OPEN')))
        if (action.reason?.kind !== 'exempt') {
          await recordChange(tx, {
            taskId: action.taskId,
            housingUnitId,
            kind: 'REASSIGNED',
            details: {
              from: before?.assignedResidentId ?? null,
              to: action.personId,
              because: action.reason?.kind === 'reassigned' ? action.reason.because : null,
            },
            actor: {},
          })
        }
        break
      }
      case 'create':
        await tx
          .insert(choreOccurrence)
          .values({
            taskId: action.taskId,
            housingUnitId,
            windowStart: action.window.start,
            dueDate: action.window.due,
            assignedResidentId: action.personId,
            assignReason: action.reason,
          })
          .onConflictDoNothing()
        break
    }
  }
  await tickMoveInRota(tx, housingUnitId, actions, now)
}

/**
 * The move-in checklist's "Im Ämtliplan eingetragen": a newcomer takes part in
 * every standing task from their move-in day by default, so the item is true
 * the moment they are first given a round — tick it then, instead of leaving
 * it to somebody to remember.
 */
async function tickMoveInRota(
  tx: Tx,
  housingUnitId: string,
  actions: readonly PlanAction[],
  now: Date,
): Promise<void> {
  const people = [
    ...new Set(
      actions.flatMap((a) =>
        (a.type === 'create' || a.type === 'reassign') && a.personId ? [a.personId] : [],
      ),
    ),
  ]
  if (people.length === 0) return
  const since = new Date(now.getTime() - MOVE_IN_WINDOW_DAYS * 24 * 60 * 60 * 1000)
  const fresh = await tx
    .select({ id: placement.id })
    .from(placement)
    .where(
      and(
        eq(placement.housingUnitId, housingUnitId),
        eq(placement.status, 'ACTIVE'),
        inArray(placement.residentId, people),
        gte(placement.startDate, since),
      ),
    )
  for (const row of fresh) {
    await tx
      .insert(moveInChecklistItem)
      .values({ placementId: row.id, item: 'choreRota' })
      .onConflictDoNothing()
  }
}

/**
 * Bring one flat's rounds up to date. Returns the actions applied (for the
 * cron's count and for tests). Never throws into a page: a failure is the
 * caller's to log, and the board simply shows the last applied state.
 */
export async function reconcileFlat(
  housingUnitId: string,
  now: Date = new Date(),
): Promise<PlanAction[]> {
  const today = zurichDay(now)
  return db.transaction(async (tx) => {
    // One reconcile per flat at a time; others wait, then see a converged state.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'chores:' + housingUnitId}))`)
    const { input } = await loadPlanInput(tx, housingUnitId, today)
    const actions = planFlat(input)
    if (actions.length > 0) await applyActions(tx, housingUnitId, actions, now)
    return actions
  })
}

/** Reconcile, but a page must still render if it fails. */
export async function reconcileFlatQuietly(housingUnitId: string, now?: Date): Promise<void> {
  try {
    await reconcileFlat(housingUnitId, now)
  } catch (error) {
    const { logger } = await import('@/lib/logger')
    logger.errorWithCause('Chore reconcile failed', error)
  }
}

/** Every flat with a scheduled task or an open round — the cron's work list. */
export async function flatsWithStandingTasks(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ id: householdTask.housingUnitId })
    .from(householdTask)
    .where(and(isNull(householdTask.archivedAt), sql`${householdTask.frequency} IS NOT NULL`))
  const open = await db
    .selectDistinct({ id: choreOccurrence.housingUnitId })
    .from(choreOccurrence)
    .where(eq(choreOccurrence.status, 'OPEN'))
  return [...new Set([...rows, ...open].map((r) => r.id))].sort()
}

/**
 * Inside the completion transaction: the open round of this task, if this
 * completion fulfils it, is DONE — by whoever did it. The doer need not be the
 * person whose turn it was: the work counts for the doer (their minutes) and
 * the round is fulfilled; the next round then goes by the new balances.
 */
export async function fulfilOpenRound(
  tx: Tx,
  taskId: string,
  completion: { id: string; completedById: string; completedAt: Date },
): Promise<string | null> {
  const [round] = await tx
    .select({ id: choreOccurrence.id, windowStart: choreOccurrence.windowStart })
    .from(choreOccurrence)
    .where(and(eq(choreOccurrence.taskId, taskId), eq(choreOccurrence.status, 'OPEN')))
    .orderBy(choreOccurrence.dueDate)
    .limit(1)
  if (!round || !completionFulfils(round, zurichDay(completion.completedAt))) return null
  await tx
    .update(choreOccurrence)
    .set({
      status: 'DONE',
      doneByResidentId: completion.completedById,
      completionId: completion.id,
      closedAt: completion.completedAt,
    })
    .where(and(eq(choreOccurrence.id, round.id), eq(choreOccurrence.status, 'OPEN')))
  return round.id
}

export interface RoundView {
  id: string
  taskId: string
  windowStart: string
  dueDate: string
  status: string
  assignReason: unknown
  closedAt: Date | null
  assigned: { id: string; code: string; displayName: string | null } | null
  doneBy: { id: string; code: string; displayName: string | null } | null
}

/** Open rounds plus the last weeks' closed ones, with names — for the boards. */
export async function loadRounds(
  housingUnitId: string,
  options: { taskId?: string; sinceDays?: number } = {},
): Promise<RoundView[]> {
  const since = addDays(zurichDay(new Date()), -(options.sinceDays ?? 28))
  const rows = await db
    .select({
      id: choreOccurrence.id,
      taskId: choreOccurrence.taskId,
      windowStart: choreOccurrence.windowStart,
      dueDate: choreOccurrence.dueDate,
      status: choreOccurrence.status,
      assignReason: choreOccurrence.assignReason,
      closedAt: choreOccurrence.closedAt,
      assignedResidentId: choreOccurrence.assignedResidentId,
      doneByResidentId: choreOccurrence.doneByResidentId,
    })
    .from(choreOccurrence)
    .where(
      and(
        eq(choreOccurrence.housingUnitId, housingUnitId),
        options.taskId ? eq(choreOccurrence.taskId, options.taskId) : undefined,
        or(eq(choreOccurrence.status, 'OPEN'), gte(choreOccurrence.dueDate, since)),
        sql`${choreOccurrence.status} <> 'CANCELLED'`,
      ),
    )
    .orderBy(desc(choreOccurrence.dueDate))
  const ids = [
    ...new Set(
      rows.flatMap((r) => [r.assignedResidentId, r.doneByResidentId]).filter(Boolean) as string[],
    ),
  ]
  const people = ids.length
    ? await db
        .select({ id: resident.id, code: resident.code, displayName: resident.displayName })
        .from(resident)
        .where(inArray(resident.id, ids))
    : []
  const byId = new Map(people.map((p) => [p.id, p]))
  return rows.map((r) => ({
    id: r.id,
    taskId: r.taskId,
    windowStart: r.windowStart,
    dueDate: r.dueDate,
    status: r.status,
    assignReason: r.assignReason,
    closedAt: r.closedAt,
    assigned: r.assignedResidentId ? (byId.get(r.assignedResidentId) ?? null) : null,
    doneBy: r.doneByResidentId ? (byId.get(r.doneByResidentId) ?? null) : null,
  }))
}

export interface PauseView {
  id: string
  residentId: string
  startsOn: string
  endsOn: string
  reason: string
}

/** Pauses that are running now or start later. */
export async function loadCurrentPauses(housingUnitId: string): Promise<PauseView[]> {
  const today = zurichDay(new Date())
  return db
    .select({
      id: chorePause.id,
      residentId: chorePause.residentId,
      startsOn: chorePause.startsOn,
      endsOn: chorePause.endsOn,
      reason: chorePause.reason,
    })
    .from(chorePause)
    .where(and(eq(chorePause.housingUnitId, housingUnitId), gte(chorePause.endsOn, today)))
    .orderBy(chorePause.startsOn)
}

export interface ChangeView {
  id: string
  createdAt: Date
  kind: string
  details: unknown
  actorResidentId: string | null
  actorStaffId: string | null
}

export async function loadChanges(taskId: string, limit = 30): Promise<ChangeView[]> {
  return db
    .select({
      id: choreChange.id,
      createdAt: choreChange.createdAt,
      kind: choreChange.kind,
      details: choreChange.details,
      actorResidentId: choreChange.actorResidentId,
      actorStaffId: choreChange.actorStaffId,
    })
    .from(choreChange)
    .where(eq(choreChange.taskId, taskId))
    .orderBy(desc(choreChange.createdAt))
    .limit(limit)
}
