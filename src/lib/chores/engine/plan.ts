/**
 * One pass over a flat's standing tasks: what should change today.
 *
 * Pure: it receives the flat's state and returns ACTIONS; the app applies
 * them. Run it as often as you like — on a page view, on every completion, from
 * the daily cron — it converges: a second pass over the applied result returns
 * nothing. That is what makes it safe to call from three places without a lock
 * on the rules (the app still serialises the writes).
 *
 * Per task, in id order (so the outcome never depends on query order):
 *
 *   1. an open round on an archived or unscheduled task is CANCELLED;
 *   2. an open round past its due date + grace days is MISSED — a fact the
 *      flat sees, no verdict; the next round is then put on someone;
 *   3. an open round whose person cannot do it — moved out, away on the due
 *      day, no longer taking part, exempted this once — is REASSIGNED;
 *   4. a scheduled task with no open round gets its NEXT round CREATED, on
 *      whoever is furthest behind (see `fairness.ts`). With nobody able to
 *      take it (an empty flat, everyone away) nothing is created: the round
 *      waits rather than landing on nobody.
 *
 * Rounds handed out earlier in the same pass count as booked minutes for
 * their person, so three tasks due the same week do not all land on the one
 * person who was behind on Monday morning.
 */
import { addDays, daysBetween, type ISODate } from '@bitbaum/whenkit'
import {
  isPaused,
  livesThere,
  pickNext,
  proratedBalances,
  type Contribution,
  type Pause,
  type Stay,
  type TurnCandidate,
  type TurnPick,
  type TurnReason,
} from './fairness'
import { nextWindow, type Frequency, type Window } from './schedule'

export interface OpenRound {
  id: string
  start: ISODate
  due: ISODate
  personId: string | null
  /** People excused from THIS round (illness, a one-off exemption). */
  exempt: readonly string[]
}

export interface PlanTask {
  id: string
  frequency: Frequency | null
  archived: boolean
  graceDays: number
  /** Minutes one round is booked at while it is open. */
  minutes: number
  /** People living there who do not take part in this task. */
  excluded: readonly string[]
  open: OpenRound | null
  /** Due date of the latest round ever made for this task, open or not. */
  lastDue: ISODate | null
}

export interface PlanInput {
  today: ISODate
  tasks: readonly PlanTask[]
  stays: readonly Stay[]
  pauses: readonly Pause[]
  /** Minutes actually done in the fairness window, by anyone, on any task of the flat. */
  done: readonly Contribution[]
  /** Who had which task when (assigned or did it) — for the tie-break. */
  turns: readonly { taskId: string; personId: string; day: ISODate }[]
}

export type PlanAction =
  | { type: 'cancel'; taskId: string; roundId: string }
  | { type: 'miss'; taskId: string; roundId: string }
  | {
      type: 'reassign'
      taskId: string
      roundId: string
      personId: string | null
      reason: TurnReason | null
    }
  | { type: 'create'; taskId: string; window: Window; personId: string; reason: TurnReason }

/** Last day a round may still be done before it counts as missed. */
export function lastChanceDay(due: ISODate, graceDays: number): ISODate {
  return addDays(due, Math.max(0, graceDays))
}

/** A round is overdue from the day after its due date. */
export function isOverdue(due: ISODate, today: ISODate): boolean {
  return daysBetween(due, today) > 0
}

/** Why a person cannot hold a round, or null when they can. */
export function unableBecause(
  personId: string,
  round: Pick<OpenRound, 'due' | 'exempt'>,
  task: Pick<PlanTask, 'excluded'>,
  input: Pick<PlanInput, 'today' | 'stays' | 'pauses'>,
): 'left' | 'away' | 'excluded' | 'exempt' | null {
  if (task.excluded.includes(personId)) return 'excluded'
  if (round.exempt.includes(personId)) return 'exempt'
  // A round still ahead needs its person there on the due day. A round already
  // overdue only needs them still living there: a pause set later must not
  // quietly hand an overdue job to somebody else.
  const ahead = !isOverdue(round.due, input.today)
  const day = ahead ? round.due : input.today
  if (!livesThere(personId, day, input.stays)) return 'left'
  if (ahead && isPaused(personId, round.due, input.pauses)) return 'away'
  return null
}

function stayStart(personId: string, day: ISODate, stays: readonly Stay[]): ISODate {
  const covering = stays.filter(
    (stay) =>
      stay.personId === personId &&
      daysBetween(stay.from, day) >= 0 &&
      (stay.until === null || daysBetween(day, stay.until) >= 0),
  )
  const latest = covering.sort((a, b) => daysBetween(a.from, b.from))[0]
  return latest?.from ?? day
}

/**
 * The fair pick for one round among the people able to hold it, given the
 * minutes done and booked so far. Exported for the swap/exemption paths and
 * for tests; `planFlat` is the normal caller.
 */
export function pickForRound(
  round: Pick<OpenRound, 'due' | 'exempt'>,
  task: Pick<PlanTask, 'id' | 'excluded'>,
  input: Pick<PlanInput, 'today' | 'stays' | 'pauses' | 'turns'>,
  minutes: readonly Contribution[],
): TurnPick | null {
  const people = [...new Set(input.stays.map((stay) => stay.personId))].sort()
  const able = people.filter((id) => unableBecause(id, round, task, input) === null)
  if (able.length === 0) return null
  const balances = proratedBalances(minutes, input.stays, input.pauses)
  const candidates: TurnCandidate[] = able.map((personId) => {
    const days = input.turns
      .filter((turn) => turn.taskId === task.id && turn.personId === personId)
      .map((turn) => turn.day)
      .sort((a, b) => daysBetween(b, a))
    return {
      personId,
      balanceMinutes: balances.get(personId)?.balanceMinutes ?? 0,
      lastTurn: days[0] ?? null,
      joined: stayStart(personId, round.due, input.stays),
    }
  })
  return pickNext(candidates)
}

export function planFlat(input: PlanInput): PlanAction[] {
  const actions: PlanAction[] = []
  const tasks = [...input.tasks].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const turns = [...input.turns]

  // Booked minutes: every round currently open and held counts for its person.
  const booked = new Map<string, Contribution>()
  for (const task of tasks) {
    if (task.open?.personId) {
      booked.set(task.open.id, {
        personId: task.open.personId,
        day: task.open.due,
        minutes: task.minutes,
      })
    }
  }
  const ledger = () => [...input.done, ...booked.values()]

  for (const task of tasks) {
    let open = task.open
    let lastDue = task.lastDue

    if (open && (task.archived || !task.frequency)) {
      actions.push({ type: 'cancel', taskId: task.id, roundId: open.id })
      booked.delete(open.id)
      continue
    }

    if (open && daysBetween(lastChanceDay(open.due, task.graceDays), input.today) > 0) {
      actions.push({ type: 'miss', taskId: task.id, roundId: open.id })
      booked.delete(open.id)
      lastDue = open.due
      open = null
    }

    if (open) {
      const holder = open.personId
      const why = holder ? unableBecause(holder, open, task, input) : 'left'
      if (why !== null) {
        booked.delete(open.id)
        const pick = pickForRound(open, task, { ...input, turns }, ledger())
        if (pick || holder) {
          let reason: TurnReason | null = null
          if (pick && !holder) reason = pick.reason
          else if (pick && holder && why === 'exempt') {
            reason = { kind: 'exempt', fromPersonId: holder }
          } else if (pick && holder && why !== 'exempt') {
            reason = { kind: 'reassigned', fromPersonId: holder, because: why }
          }
          actions.push({
            type: 'reassign',
            taskId: task.id,
            roundId: open.id,
            personId: pick?.personId ?? null,
            reason,
          })
        }
        if (pick) {
          booked.set(open.id, { personId: pick.personId, day: open.due, minutes: task.minutes })
          turns.push({ taskId: task.id, personId: pick.personId, day: open.due })
        }
      }
      continue
    }

    if (task.archived || !task.frequency) continue
    const window = nextWindow(task.frequency, lastDue, input.today)
    const round = { due: window.due, exempt: [] as string[] }
    const pick = pickForRound(round, task, { ...input, turns }, ledger())
    if (!pick) continue
    actions.push({
      type: 'create',
      taskId: task.id,
      window,
      personId: pick.personId,
      reason: pick.reason,
    })
    booked.set(`new:${task.id}`, {
      personId: pick.personId,
      day: window.due,
      minutes: task.minutes,
    })
    turns.push({ taskId: task.id, personId: pick.personId, day: window.due })
  }

  return actions
}
