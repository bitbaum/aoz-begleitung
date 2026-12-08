/**
 * The simulated world's standing tasks — pure row building, tested in
 * `__tests__/simulation.test.ts`; `scripts/db/simulation/chores.ts` writes.
 *
 * Every simulated flat's three core chores (bathroom, kitchen, bins) get a
 * rhythm; their past completions become DONE rounds; one flat gets a MISSED
 * round, one person away ("abwesend bis …"), and — after the engine has handed
 * out this week's rounds — one accepted swap. Deterministic ids, so a re-run
 * inserts nothing.
 */
import { addDays, type ISODate } from '@bitbaum/whenkit'
import { zurichDay } from './adapt'
import { windowContaining, type Frequency } from './engine'

/** By the core module's CHORES order: bathroom, kitchen, bins. */
export const SIMULATED_FREQUENCIES: readonly Frequency[] = [
  { kind: 'perWeek', times: 1 },
  { kind: 'perWeek', times: 2 },
  { kind: 'weekdays', days: [2, 5] },
]

export interface SimUnit {
  id: string
  code: string
  residentIds: string[]
}

export interface SimCompletion {
  id: string
  taskId: string
  completedById: string
  completedAt: Date
}

export const simChoreId = (kind: string, ...parts: (string | number)[]) =>
  ['sim', kind, ...parts.map(String)].join('-')

/** The core module's task id for chore `index` of a flat (scripts/db/simulation/core.ts). */
export const coreTaskId = (unitCode: string, index: number) =>
  simChoreId('task', unitCode, index + 1)

export function buildSimulatedChores(
  units: readonly SimUnit[],
  completions: readonly SimCompletion[],
  today: ISODate,
) {
  const lived = units.filter((u) => u.residentIds.length > 0)
  const tasks = lived.flatMap((unit) =>
    SIMULATED_FREQUENCIES.map((frequency, index) => ({
      id: coreTaskId(unit.code, index),
      housingUnitId: unit.id,
      frequency,
    })),
  )
  const taskById = new Map(tasks.map((t) => [t.id, t]))

  const rounds: {
    id: string
    taskId: string
    housingUnitId: string
    windowStart: string
    dueDate: string
    status: 'DONE' | 'MISSED'
    assignedResidentId: string
    doneByResidentId: string | null
    completionId: string | null
    assignReason: { kind: 'leastRecent'; lastTurn: null }
    closedAt: Date
  }[] = []
  const seen = new Set<string>()
  for (const completion of [...completions].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const task = taskById.get(completion.taskId)
    if (!task) continue
    const window = windowContaining(task.frequency, zurichDay(completion.completedAt))
    if (window.due >= today) continue // this week's round is the engine's to hand out
    const key = `${task.id}:${window.due}`
    if (seen.has(key)) continue
    seen.add(key)
    rounds.push({
      id: simChoreId('round', task.id, window.due),
      taskId: task.id,
      housingUnitId: task.housingUnitId,
      windowStart: window.start,
      dueDate: window.due,
      status: 'DONE',
      assignedResidentId: completion.completedById,
      doneByResidentId: completion.completedById,
      completionId: completion.id,
      assignReason: { kind: 'leastRecent', lastTurn: null },
      closedAt: completion.completedAt,
    })
  }

  // One flat sees a round that was not done: four weeks back, the bathroom.
  const shared = lived.filter((u) => u.residentIds.length >= 2)
  const missedUnit = shared[0]
  if (missedUnit) {
    const task = taskById.get(coreTaskId(missedUnit.code, 0))!
    const window = windowContaining(task.frequency, addDays(today, -28))
    rounds.push({
      id: simChoreId('round', task.id, window.due),
      taskId: task.id,
      housingUnitId: missedUnit.id,
      windowStart: window.start,
      dueDate: window.due,
      status: 'MISSED',
      assignedResidentId: missedUnit.residentIds[1],
      doneByResidentId: null,
      completionId: null,
      assignReason: { kind: 'leastRecent', lastTurn: null },
      closedAt: new Date(`${addDays(window.due, 3)}T08:00:00Z`),
    })
  }

  // One person officially placed but away for three weeks.
  const pauseUnit = shared.find((u) => u.residentIds.length >= 3) ?? shared[0]
  const pauses = pauseUnit
    ? [
        {
          id: simChoreId('pause', pauseUnit.code),
          residentId: pauseUnit.residentIds[pauseUnit.residentIds.length - 1],
          housingUnitId: pauseUnit.id,
          startsOn: today,
          endsOn: addDays(today, 21),
          reason: 'AWAY' as const,
        },
      ]
    : []

  return { tasks, rounds, pauses, swapUnit: shared[0] ?? null }
}
