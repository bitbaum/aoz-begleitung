/**
 * Simulation hook for standing household tasks (fair turns).
 *
 * Gives every simulated flat's core chores a rhythm, turns their past
 * completions into DONE rounds, adds one MISSED round and one person away,
 * lets the real engine hand out this week's rounds (`reconcileFlat`), then
 * records one accepted swap. Row building is pure and tested in
 * `src/lib/chores/simulation.ts`; this file only writes, and only rows of
 * simulated flats (`ctx.units`). Idempotent: deterministic ids,
 * `onConflictDoNothing`, and a frequency is only set where none is yet.
 */
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import {
  choreChange,
  chorePause,
  choreOccurrence,
  householdTask,
  taskCompletion,
  taskRequest,
} from '@/lib/db'
import { zurichDay } from '@/lib/chores/adapt'
import { reconcileFlat } from '@/lib/chores/standing'
import { buildSimulatedChores, coreTaskId, simChoreId } from '@/lib/chores/simulation'
import type { SimulationContext, SimulationDb } from './context'
import { simulatedParents, type ResetStep } from './reset'

export async function simulateChores(ctx: SimulationContext): Promise<{
  tasks: number
  rounds: number
  pauses: number
  swaps: number
}> {
  const { db } = ctx
  const today = zurichDay(ctx.now)
  const unitIds = ctx.units.map((u) => u.id)
  if (unitIds.length === 0) return { tasks: 0, rounds: 0, pauses: 0, swaps: 0 }

  const completions = await db
    .select({
      id: taskCompletion.id,
      taskId: taskCompletion.taskId,
      completedById: taskCompletion.completedById,
      completedAt: taskCompletion.completedAt,
    })
    .from(taskCompletion)
    .innerJoin(householdTask, eq(taskCompletion.taskId, householdTask.id))
    .where(inArray(householdTask.housingUnitId, unitIds))
  const plan = buildSimulatedChores(ctx.units, completions, today)

  let tasks = 0
  for (const task of plan.tasks) {
    const updated = await db
      .update(householdTask)
      .set({ frequency: task.frequency, taskType: 'RECURRING_SCHEDULED' })
      .where(
        and(
          eq(householdTask.id, task.id),
          eq(householdTask.housingUnitId, task.housingUnitId),
          isNull(householdTask.frequency),
        ),
      )
      .returning({ id: householdTask.id })
    tasks += updated.length
  }
  for (const round of plan.rounds) {
    await db.insert(choreOccurrence).values(round).onConflictDoNothing()
  }
  for (const pause of plan.pauses) {
    await db.insert(chorePause).values(pause).onConflictDoNothing()
  }

  // This week's rounds, by the same rules real flats get.
  for (const unit of ctx.units.filter((u) => u.residentIds.length > 0)) {
    await reconcileFlat(unit.id, ctx.now)
  }

  // One accepted swap: the kitchen's open round, taken over by a flatmate.
  let swaps = 0
  const swapUnit = plan.swapUnit
  if (swapUnit) {
    const kitchen = coreTaskId(swapUnit.code, 1)
    const [round] = await db
      .select()
      .from(choreOccurrence)
      .where(and(eq(choreOccurrence.taskId, kitchen), eq(choreOccurrence.status, 'OPEN')))
      .limit(1)
    const holder = round?.assignedResidentId
    const taker = swapUnit.residentIds.find((id) => id !== holder)
    if (round && holder && taker) {
      const [inserted] = await db
        .insert(taskRequest)
        .values({
          id: simChoreId('swap', swapUnit.code),
          taskId: kitchen,
          requestedById: holder,
          requestedResidentId: taker,
          message: 'Kannst du diese Woche übernehmen? Ich mache dafür nächste Woche.',
          status: 'ACCEPTED',
          occurrenceId: round.id,
        })
        .onConflictDoNothing()
        .returning({ id: taskRequest.id })
      if (inserted) {
        await db
          .update(choreOccurrence)
          .set({ assignedResidentId: taker, assignReason: { kind: 'swap', fromPersonId: holder } })
          .where(eq(choreOccurrence.id, round.id))
        await db
          .insert(choreChange)
          .values({
            id: simChoreId('change', 'swap', swapUnit.code),
            taskId: kitchen,
            housingUnitId: swapUnit.id,
            kind: 'SWAPPED',
            details: { from: holder, to: taker, due: round.dueDate },
            actorResidentId: taker,
          })
          .onConflictDoNothing()
        swaps = 1
      }
    }
  }

  return { tasks, rounds: plan.rounds.length, pauses: plan.pauses.length, swaps }
}

/** Rounds, pauses and change history of simulated flats — before the core reset. */
export function choresResetSteps(db: SimulationDb): ResetStep[] {
  const sim = simulatedParents(db)
  return [
    {
      label: 'chore change history',
      query: db.delete(choreChange).where(inArray(choreChange.housingUnitId, sim.units)),
    },
    {
      label: 'chore rounds',
      query: db.delete(choreOccurrence).where(inArray(choreOccurrence.housingUnitId, sim.units)),
    },
    {
      label: 'chore pauses',
      query: db
        .delete(chorePause)
        .where(
          or(
            inArray(chorePause.housingUnitId, sim.units),
            inArray(chorePause.residentId, sim.residents),
          ),
        ),
    },
  ]
}
