/**
 * Whose turn it is, from who has carried how much.
 *
 * THE SIGNAL is the minutes balance (see `lib/chores/balances.ts` for why
 * minutes and why a balance): done minus fair share. Whoever is furthest
 * BEHIND their own share goes next. Ties — within a minute — go to whoever had
 * this task longest ago; a last tie goes by id, so the same inputs always give
 * the same person. Nothing random, so every turn can be explained afterwards.
 *
 * THE SHARE IS PRO-RATED BY PRESENCE. Each completed job is split among the
 * people who were living in the flat and not on a pause THAT DAY. Two things
 * follow, and both are the point:
 *
 *   - somebody who moves in on the 20th owes nothing for the 1st–19th, so
 *     they join at a fair starting point, not with a debt;
 *   - somebody away for three weeks ("abwesend bis …") is not charged a share
 *     of the work done while they were away, so a pause never reads as a
 *     shortfall when they come back.
 *
 * With nobody present (the doer was on a pause and alone), the job's share
 * falls on the doer, so the balances still sum to zero.
 */
import { daysBetween, type ISODate } from '@bitbaum/whenkit'

/** A stretch of living in the flat. `until` null = still there. Inclusive. */
export interface Stay {
  personId: string
  from: ISODate
  until: ISODate | null
}

/** "Abwesend bis …", illness, an agreed exemption: no turns, no share. Inclusive. */
export interface Pause {
  personId: string
  from: ISODate
  until: ISODate
}

/** Minutes somebody put in (or is booked to put in) on a day. */
export interface Contribution {
  personId: string
  day: ISODate
  minutes: number
}

export interface Balance {
  personId: string
  doneMinutes: number
  shareMinutes: number
  /** done − share. Negative = behind their share. */
  balanceMinutes: number
}

const within = (day: ISODate, from: ISODate, until: ISODate | null) =>
  daysBetween(from, day) >= 0 && (until === null || daysBetween(day, until) >= 0)

export function livesThere(personId: string, day: ISODate, stays: readonly Stay[]): boolean {
  return stays.some((stay) => stay.personId === personId && within(day, stay.from, stay.until))
}

export function isPaused(personId: string, day: ISODate, pauses: readonly Pause[]): boolean {
  return pauses.some((pause) => pause.personId === personId && within(day, pause.from, pause.until))
}

/** Living there and not on a pause, that day. */
export function isPresent(
  personId: string,
  day: ISODate,
  stays: readonly Stay[],
  pauses: readonly Pause[],
): boolean {
  return livesThere(personId, day, stays) && !isPaused(personId, day, pauses)
}

/** Everyone who ever stayed, in a stable order. */
export function peopleOf(stays: readonly Stay[]): string[] {
  return [...new Set(stays.map((stay) => stay.personId))].sort()
}

/**
 * Pro-rated balances over the given contributions. Everyone with a stay
 * appears (at 0 before their first job); a doer without a stay (moved out
 * since) appears too, so the sum stays zero.
 */
export function proratedBalances(
  contributions: readonly Contribution[],
  stays: readonly Stay[],
  pauses: readonly Pause[],
): Map<string, Balance> {
  const people = peopleOf(stays)
  const result = new Map<string, Balance>()
  const row = (personId: string) => {
    let balance = result.get(personId)
    if (!balance) {
      balance = { personId, doneMinutes: 0, shareMinutes: 0, balanceMinutes: 0 }
      result.set(personId, balance)
    }
    return balance
  }
  for (const personId of people) row(personId)

  for (const contribution of contributions) {
    if (!(contribution.minutes > 0)) continue
    row(contribution.personId).doneMinutes += contribution.minutes
    const present = people.filter((id) => isPresent(id, contribution.day, stays, pauses))
    const sharers = present.length > 0 ? present : [contribution.personId]
    const share = contribution.minutes / sharers.length
    for (const id of sharers) row(id).shareMinutes += share
  }

  for (const balance of result.values()) {
    balance.balanceMinutes = balance.doneMinutes - balance.shareMinutes
  }
  return result
}

export interface TurnCandidate {
  personId: string
  balanceMinutes: number
  /** Last day this person had (or did) THIS task; null = never. */
  lastTurn: ISODate | null
  /** First day of their current stay — stands in for `lastTurn` when they never had one. */
  joined: ISODate
}

/** Why this person — stored with the assignment, rendered as a sentence. */
export type TurnReason =
  | { kind: 'only' }
  | { kind: 'behind'; balanceMinutes: number }
  | { kind: 'leastRecent'; lastTurn: ISODate | null }
  | { kind: 'swap'; fromPersonId: string | null }
  | { kind: 'reassigned'; fromPersonId: string | null; because: 'away' | 'left' | 'excluded' }
  | { kind: 'exempt'; fromPersonId: string }

export interface TurnPick {
  personId: string
  reason: TurnReason
}

/** Balances are compared in whole minutes: what the page shows is what decided. */
const wholeMinutes = (value: number) => Math.round(value)

/**
 * A newcomer who never had this task counts as having had it on the day they
 * moved in. Otherwise every tie would go to the person who just arrived —
 * "fair starting point" cuts both ways.
 */
const effectiveLastTurn = (candidate: TurnCandidate) => candidate.lastTurn ?? candidate.joined

export function compareCandidates(a: TurnCandidate, b: TurnCandidate): number {
  const byBalance = wholeMinutes(a.balanceMinutes) - wholeMinutes(b.balanceMinutes)
  if (byBalance !== 0) return byBalance
  const byRecency = daysBetween(effectiveLastTurn(b), effectiveLastTurn(a))
  if (byRecency !== 0) return byRecency
  return a.personId < b.personId ? -1 : a.personId > b.personId ? 1 : 0
}

/** The next person, with the reason; null when nobody can take a turn. */
export function pickNext(candidates: readonly TurnCandidate[]): TurnPick | null {
  if (candidates.length === 0) return null
  const sorted = [...candidates].sort(compareCandidates)
  const [first, second] = sorted
  if (!second) return { personId: first.personId, reason: { kind: 'only' } }
  if (wholeMinutes(first.balanceMinutes) < wholeMinutes(second.balanceMinutes)) {
    return {
      personId: first.personId,
      reason: { kind: 'behind', balanceMinutes: wholeMinutes(first.balanceMinutes) },
    }
  }
  return { personId: first.personId, reason: { kind: 'leastRecent', lastTurn: first.lastTurn } }
}
