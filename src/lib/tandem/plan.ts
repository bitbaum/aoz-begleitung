/**
 * The next meeting of a pair, seen by one of the two. Pure, so every state is
 * a unit test; reading and writing live in `lib/actions/tandem.ts`.
 */
import type { TandemPartyId } from './lifecycle'

export type TandemSide = 'CLIENT' | 'VOLUNTEER'

export interface OpenPlan {
  id: string
  startsAt: Date
  place: string
  proposedBy: TandemPartyId
  confirmedAt: Date | null
}

export type PlanView =
  /** Nothing arranged, or a suggestion whose time passed without a yes. */
  | { kind: 'NONE' }
  | { kind: 'WAITING'; plan: OpenPlan }
  | { kind: 'ANSWER'; plan: OpenPlan }
  | { kind: 'AGREED'; plan: OpenPlan }
  /** Agreed and the time has passed: did you meet? */
  | { kind: 'HELD'; plan: OpenPlan }

export function planView(plan: OpenPlan | null | undefined, side: TandemSide, now: Date): PlanView {
  if (!plan) return { kind: 'NONE' }
  const past = plan.startsAt.getTime() <= now.getTime()
  if (plan.confirmedAt) return { kind: past ? 'HELD' : 'AGREED', plan }
  if (past) return { kind: 'NONE' }
  return { kind: plan.proposedBy === side ? 'WAITING' : 'ANSWER', plan }
}

/** A plan somebody may still count on: not yet over. */
export function isUpcoming(plan: Pick<OpenPlan, 'startsAt'> | null | undefined, now: Date) {
  return Boolean(plan && plan.startsAt.getTime() > now.getTime())
}
