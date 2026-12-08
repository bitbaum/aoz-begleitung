/**
 * AOZ rows → the engine's plain data. Pure, so each mapping rule is a test.
 *
 * The flat's clock is Europe/Zurich: "today", a move-in date and a completion
 * all become the Zurich calendar day they happened on (whenkit `todayIn`), so
 * a job done at 00:30 on a Wednesday counts for Wednesday, also in summer.
 */
import { todayIn, type ISODate } from '@bitbaum/whenkit'
import { completionMinutes } from './balances'
import {
  parseFrequency,
  type Contribution,
  type Frequency,
  type OpenRound,
  type Pause,
  type PlanTask,
  type Stay,
  type TurnReason,
} from './engine'

export const FLAT_ZONE = 'Europe/Zurich'

/** Days after the due date before an undone round is recorded as missed. */
export const DEFAULT_GRACE_DAYS = 2
export const MAX_GRACE_DAYS = 14

export function zurichDay(at: Date): ISODate {
  return todayIn(FLAT_ZONE, at)
}

/** First day of the Zurich month `day` is in — the fairness window (same as the balance card). */
export function monthStart(day: ISODate): ISODate {
  return `${day.slice(0, 8)}01`
}

export interface PlacementRow {
  residentId: string
  startDate: Date
  endDate: Date | null
  status: 'ACTIVE' | 'ENDED' | 'TRANSFERRED'
  updatedAt: Date
  /** A placeholder has nobody behind it: no turns, no share. */
  isPlaceholder?: boolean
}

/**
 * Who lived in the flat when. An ended placement without an end date ended
 * the day it was last touched — the honest lower bound we have. An ACTIVE one
 * with a planned end date is still a stay up to that day.
 */
export function staysFrom(placements: readonly PlacementRow[]): Stay[] {
  return placements
    .filter((p) => !p.isPlaceholder)
    .map((p) => ({
      personId: p.residentId,
      from: zurichDay(p.startDate),
      until: p.endDate
        ? zurichDay(p.endDate)
        : p.status === 'ACTIVE'
          ? null
          : zurichDay(p.updatedAt),
    }))
}

export interface PauseRow {
  residentId: string
  startsOn: string
  endsOn: string
}

export function pausesFrom(rows: readonly PauseRow[]): Pause[] {
  return rows.map((row) => ({ personId: row.residentId, from: row.startsOn, until: row.endsOn }))
}

export interface CompletionRow {
  completedById: string
  completedAt: Date
  durationMinutes: number | null
  taskEstimatedMinutes: number | null
}

/** Completions → minutes on Zurich days, using the SAME weighting as the balance card. */
export function contributionsFrom(rows: readonly CompletionRow[]): Contribution[] {
  return rows.map((row) => ({
    personId: row.completedById,
    day: zurichDay(row.completedAt),
    minutes: completionMinutes({
      completedById: row.completedById,
      durationMinutes: row.durationMinutes,
      taskEstimatedMinutes: row.taskEstimatedMinutes,
    }),
  }))
}

export interface TaskRow {
  id: string
  frequency: unknown
  archivedAt: Date | null
  isCompleted: boolean
  graceDays: number | null
  estimatedMinutes: number | null
  excludedResidentIds: string[] | null
}

export interface OccurrenceRow {
  id: string
  taskId: string
  windowStart: string
  dueDate: string
  status: string
  assignedResidentId: string | null
  doneByResidentId: string | null
  exemptResidentIds: string[] | null
}

export function graceOf(task: Pick<TaskRow, 'graceDays'>): number {
  const days = task.graceDays
  return typeof days === 'number' && days >= 0 && days <= MAX_GRACE_DAYS ? days : DEFAULT_GRACE_DAYS
}

export function planTasksFrom(
  tasks: readonly TaskRow[],
  occurrences: readonly OccurrenceRow[],
): PlanTask[] {
  return tasks.map((task) => {
    const own = occurrences.filter((o) => o.taskId === task.id)
    const openRow = own.find((o) => o.status === 'OPEN') ?? null
    const lastDue =
      own
        .map((o) => o.dueDate)
        .sort()
        .at(-1) ?? null
    const open: OpenRound | null = openRow
      ? {
          id: openRow.id,
          start: openRow.windowStart,
          due: openRow.dueDate,
          personId: openRow.assignedResidentId,
          exempt: openRow.exemptResidentIds ?? [],
        }
      : null
    return {
      id: task.id,
      frequency: parseFrequency(task.frequency),
      archived: task.archivedAt !== null || task.isCompleted,
      graceDays: graceOf(task),
      minutes: completionMinutes({
        completedById: '',
        taskEstimatedMinutes: task.estimatedMinutes,
      }),
      excluded: task.excludedResidentIds ?? [],
      open,
      lastDue,
    }
  })
}

/** Who held or did which task when — the engine's tie-break input. */
export function turnsFrom(occurrences: readonly OccurrenceRow[]) {
  return occurrences.flatMap((o) => {
    const people = new Set(
      [o.assignedResidentId, o.doneByResidentId].filter((id): id is string => Boolean(id)),
    )
    return [...people].map((personId) => ({ taskId: o.taskId, personId, day: o.dueDate }))
  })
}

/**
 * Whether a completion today fulfils the open round. A round may be done from
 * the day BEFORE its window opens (the bin goes out Monday night for Tuesday);
 * anything earlier is extra work that still counts for the doer, but leaves
 * the round open.
 */
export function completionFulfils(round: { windowStart: string }, today: ISODate): boolean {
  const opens = new Date(`${round.windowStart}T00:00:00Z`).getTime()
  const now = new Date(`${today}T00:00:00Z`).getTime()
  return now >= opens - 24 * 60 * 60 * 1000
}

export function asTurnReason(value: unknown): TurnReason | null {
  if (!value || typeof value !== 'object') return null
  const kind = (value as { kind?: unknown }).kind
  return typeof kind === 'string' &&
    ['only', 'behind', 'leastRecent', 'swap', 'reassigned', 'exempt'].includes(kind)
    ? (value as TurnReason)
    : null
}

export type { Frequency }
