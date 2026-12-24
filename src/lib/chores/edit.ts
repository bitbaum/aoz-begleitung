/**
 * Editing, archiving, pausing, swapping and exempting — the writes people make
 * to standing tasks, shared by the portal (people in the flat) and staff.
 *
 * Every write records WHO changed WHAT in ChoreChange, so the flat's history
 * stays honest: a frequency that quietly became "every day", or a person who
 * quietly left the rota, is exactly what a chore dispute is later about. After
 * every write the flat is reconciled, so turns follow the change at once.
 */
import { and, eq } from 'drizzle-orm'
import {
  chorePause,
  choreOccurrence,
  db,
  householdTask,
  placement,
  taskRequest,
  type HouseholdTask,
} from '@/lib/db'
import { zurichDay } from './adapt'
import { recordChange, reconcileFlatQuietly, type ChangeActor } from './standing'
import type { TaskEdit } from './validation'

/** The fields an edit may touch, and how they are compared. */
const EDITABLE = [
  'title',
  'description',
  'instructions',
  'checklist',
  'category',
  'priority',
  'estimatedMinutes',
  'frequency',
  'excludedResidentIds',
  'graceDays',
] as const
type Editable = (typeof EDITABLE)[number]

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * Pure: the column values an edit sets and the `{ field: { from, to } }` it
 * records. "Who takes part" arrives as participants and is stored as the
 * people NOT taking part, so somebody who moves in later takes part by default.
 */
export function diffEdit(
  before: Pick<HouseholdTask, Editable>,
  edit: TaskEdit,
  flatResidentIds: readonly string[],
): {
  set: Partial<Pick<HouseholdTask, Editable>>
  changes: Record<string, { from: unknown; to: unknown }>
} {
  const next: Partial<Record<Editable, unknown>> = { ...edit }
  delete (next as Record<string, unknown>).participantIds
  if (edit.participantIds) {
    const taking = new Set(edit.participantIds)
    next.excludedResidentIds = flatResidentIds.filter((id) => !taking.has(id)).sort()
  }
  const set: Record<string, unknown> = {}
  const changes: Record<string, { from: unknown; to: unknown }> = {}
  for (const field of EDITABLE) {
    if (!(field in next)) continue
    const to = next[field] ?? (field === 'checklist' || field === 'excludedResidentIds' ? [] : null)
    const from = before[field]
    if (same(from ?? (field === 'excludedResidentIds' ? [] : null), to)) continue
    set[field] = to
    changes[field] = { from: from ?? null, to }
  }
  return { set: set as Partial<Pick<HouseholdTask, Editable>>, changes }
}

export async function activeResidentIds(housingUnitId: string): Promise<string[]> {
  const rows = await db
    .select({ id: placement.residentId })
    .from(placement)
    .where(and(eq(placement.housingUnitId, housingUnitId), eq(placement.status, 'ACTIVE')))
  return rows.map((r) => r.id)
}

export async function editTask(
  task: HouseholdTask,
  edit: TaskEdit,
  actor: ChangeActor,
): Promise<{ changed: string[] }> {
  const flat = await activeResidentIds(task.housingUnitId)
  // Only people living there can be named as taking part.
  if (edit.participantIds?.some((id) => !flat.includes(id))) {
    throw new EditRefused('participant')
  }
  const { set, changes } = diffEdit(task, edit, flat)
  const changed = Object.keys(changes)
  if (changed.length === 0) return { changed }
  if ('frequency' in set && set.frequency && task.taskType !== 'RECURRING_SCHEDULED') {
    ;(set as Record<string, unknown>).taskType = 'RECURRING_SCHEDULED'
  }
  await db.transaction(async (tx) => {
    await tx.update(householdTask).set(set).where(eq(householdTask.id, task.id))
    await recordChange(tx, {
      taskId: task.id,
      housingUnitId: task.housingUnitId,
      kind: 'EDITED',
      details: changes,
      actor,
    })
  })
  await reconcileFlatQuietly(task.housingUnitId)
  return { changed }
}

/** Deleting archives: completions, rounds and history stay; no new rounds. */
export async function archiveTask(task: HouseholdTask, actor: ChangeActor): Promise<void> {
  if (task.archivedAt) return
  await db.transaction(async (tx) => {
    await tx
      .update(householdTask)
      .set({ archivedAt: new Date() })
      .where(eq(householdTask.id, task.id))
    await recordChange(tx, {
      taskId: task.id,
      housingUnitId: task.housingUnitId,
      kind: 'ARCHIVED',
      actor,
    })
  })
  await reconcileFlatQuietly(task.housingUnitId)
}

export async function recordCreated(
  task: Pick<HouseholdTask, 'id' | 'housingUnitId'>,
  actor: ChangeActor,
): Promise<void> {
  await recordChange(db, {
    taskId: task.id,
    housingUnitId: task.housingUnitId,
    kind: 'CREATED',
    actor,
  })
  await reconcileFlatQuietly(task.housingUnitId)
}

export class EditRefused extends Error {
  constructor(readonly why: 'participant' | 'not-yours' | 'no-round' | 'past') {
    super(why)
  }
}

/**
 * "Diesmal nicht" — illness or a one-off exemption from THIS round. The round
 * goes to the next fair person; the exempted person keeps their place (their
 * balance is untouched, they simply did not get this one).
 */
export async function exemptFromRound(
  roundId: string,
  housingUnitId: string,
  residentId: string,
  actor: ChangeActor,
): Promise<void> {
  const [round] = await db
    .select()
    .from(choreOccurrence)
    .where(
      and(
        eq(choreOccurrence.id, roundId),
        eq(choreOccurrence.housingUnitId, housingUnitId),
        eq(choreOccurrence.status, 'OPEN'),
      ),
    )
  if (!round || round.assignedResidentId !== residentId) throw new EditRefused('no-round')
  await db.transaction(async (tx) => {
    await tx
      .update(choreOccurrence)
      .set({ exemptResidentIds: [...new Set([...(round.exemptResidentIds ?? []), residentId])] })
      .where(eq(choreOccurrence.id, round.id))
    await recordChange(tx, {
      taskId: round.taskId,
      housingUnitId,
      kind: 'EXEMPTED',
      details: { from: residentId, due: round.dueDate },
      actor,
    })
  })
  await reconcileFlatQuietly(housingUnitId)
}

/** Set "abwesend bis …" (or illness) for a person in the flat. Never in the past. */
export async function addPause(
  housingUnitId: string,
  pause: {
    residentId: string
    startsOn: string
    endsOn: string
    reason: 'AWAY' | 'ILLNESS' | 'EXEMPT'
  },
  actor: ChangeActor,
): Promise<void> {
  const today = zurichDay(new Date())
  if (pause.endsOn < today) throw new EditRefused('past')
  await db.insert(chorePause).values({
    residentId: pause.residentId,
    housingUnitId,
    // A pause cannot reach back: an overdue round must not be dodged afterwards.
    startsOn: pause.startsOn < today ? today : pause.startsOn,
    endsOn: pause.endsOn,
    reason: pause.reason,
    createdByResidentId: actor.residentId ?? null,
    createdByStaffId: actor.staffId ?? null,
  })
  await reconcileFlatQuietly(housingUnitId)
}

/** "Bin zurück": end a pause today (or delete one that has not started). */
export async function endPause(
  pauseId: string,
  housingUnitId: string,
  residentId: string | null,
): Promise<void> {
  const today = zurichDay(new Date())
  const [row] = await db
    .select()
    .from(chorePause)
    .where(and(eq(chorePause.id, pauseId), eq(chorePause.housingUnitId, housingUnitId)))
  if (!row || (residentId && row.residentId !== residentId)) throw new EditRefused('not-yours')
  if (row.startsOn > today) {
    await db.delete(chorePause).where(eq(chorePause.id, row.id))
  } else {
    const yesterday = new Date(`${today}T12:00:00Z`)
    yesterday.setUTCDate(yesterday.getUTCDate() - 1)
    const end = yesterday.toISOString().slice(0, 10)
    await db
      .update(chorePause)
      .set({ endsOn: end < row.startsOn ? row.startsOn : end, cancelledAt: new Date() })
      .where(eq(chorePause.id, row.id))
  }
  await reconcileFlatQuietly(housingUnitId)
}

/**
 * Pure: the ask a person made last, when it was turned down. They have to learn
 * that, or they count on somebody who said no; asking anew replaces it.
 * `requests` are newest first.
 */
export function declinedAsk<R extends { status: string; requestedBy: { id: string } }>(
  requests: readonly R[],
  residentId: string,
): R | null {
  const latest = requests.find((request) => request.requestedBy.id === residentId)
  return latest?.status === 'DECLINED' ? latest : null
}

/**
 * Pure: who may answer an ask — the person asked, or anyone for an ask to
 * everyone; never the person who asked (they cannot accept their own swap).
 */
export function canAnswerSwap(
  request: { requestedById: string; requestedResidentId: string | null; isBroadcast: boolean },
  residentId: string,
): boolean {
  if (request.requestedById === residentId) return false
  return request.isBroadcast || request.requestedResidentId === residentId
}

/**
 * Answer a "Kannst du übernehmen?". Accepting moves the open round to the
 * person who accepted; whoever then DOES it gets the minutes (completions
 * always credit the doer), so the swap is fair without any bookkeeping.
 */
export async function answerSwap(
  requestId: string,
  taskId: string,
  housingUnitId: string,
  residentId: string,
  answer: 'accept' | 'decline',
): Promise<'accepted' | 'declined'> {
  const [request] = await db
    .select()
    .from(taskRequest)
    .where(
      and(
        eq(taskRequest.id, requestId),
        eq(taskRequest.taskId, taskId),
        eq(taskRequest.status, 'PENDING'),
      ),
    )
  if (!request || !canAnswerSwap(request, residentId)) throw new EditRefused('not-yours')

  if (answer === 'decline') {
    // A broadcast stays open for the others; a direct ask is answered.
    if (!request.isBroadcast) {
      await db.update(taskRequest).set({ status: 'DECLINED' }).where(eq(taskRequest.id, request.id))
      // Nobody else is being asked: the task is free again, not «Angefragt».
      const stillAsked = await db.$count(
        taskRequest,
        and(eq(taskRequest.taskId, taskId), eq(taskRequest.status, 'PENDING')),
      )
      if (stillAsked === 0) {
        await db
          .update(householdTask)
          .set({ currentStatus: 'IDLE' })
          .where(and(eq(householdTask.id, taskId), eq(householdTask.currentStatus, 'REQUESTED')))
      }
    }
    return 'declined'
  }

  await db.transaction(async (tx) => {
    const [round] = await tx
      .select()
      .from(choreOccurrence)
      .where(
        and(
          request.occurrenceId
            ? eq(choreOccurrence.id, request.occurrenceId)
            : eq(choreOccurrence.taskId, taskId),
          eq(choreOccurrence.status, 'OPEN'),
        ),
      )
      .limit(1)
    await tx
      .update(taskRequest)
      .set({ status: 'ACCEPTED', requestedResidentId: residentId })
      .where(eq(taskRequest.id, request.id))
    if (round) {
      await tx
        .update(choreOccurrence)
        .set({
          assignedResidentId: residentId,
          assignReason: { kind: 'swap', fromPersonId: round.assignedResidentId },
        })
        .where(eq(choreOccurrence.id, round.id))
      await recordChange(tx, {
        taskId,
        housingUnitId,
        kind: 'SWAPPED',
        details: { from: round.assignedResidentId, to: residentId, due: round.dueDate },
        actor: { residentId },
      })
    }
    await tx
      .update(householdTask)
      .set({ currentStatus: 'IDLE' })
      .where(and(eq(householdTask.id, taskId), eq(householdTask.currentStatus, 'REQUESTED')))
  })
  await reconcileFlatQuietly(housingUnitId)
  return 'accepted'
}

/** The open round of a task, if any — the one a new request is about. */
export async function openRoundId(taskId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: choreOccurrence.id })
    .from(choreOccurrence)
    .where(and(eq(choreOccurrence.taskId, taskId), eq(choreOccurrence.status, 'OPEN')))
    .limit(1)
  return row?.id ?? null
}
