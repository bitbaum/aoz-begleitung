/**
 * A small, pure ranking engine: weighted factors, each of which either knows
 * something about a (subject, candidate) pair or says it does not.
 *
 * Three rules, all load-bearing:
 *
 *  1. UNKNOWN IS NEVER A MINUS. A factor that cannot judge (no interests
 *     given, no date on the offer) drops out of both the numerator and the
 *     denominator. A person who has said nothing about themselves is not
 *     ranked below one who has.
 *  2. EVERY RESULT CARRIES ITS REASONS. A factor that judges well enough
 *     (`value >= REASON_THRESHOLD`) names a reason key; a candidate with no
 *     reason is not suggested at all — «Für Sie passend, weil …» must be able
 *     to finish its sentence.
 *  3. RULES, NOT AI. Deterministic, explainable, testable; no DB or Next
 *     imports, so the same engine runs in a page, a cron job and a test.
 */

export type FactorResult =
  | { known: false }
  | {
      known: true
      /** 0 … 1: how well this pair fits on this factor. */
      value: number
      /** Message key explaining a good fit; shown only when `value` is high. */
      reason?: string
    }

export interface MatchFactor<S, C> {
  id: string
  /** Relative importance, > 0. */
  weight: number
  judge(subject: S, candidate: C): FactorResult
}

export interface MatchResult<C> {
  candidate: C
  /** 0 … 1, over the factors that knew something. */
  score: number
  /** Reason keys, strongest factor first. Never empty in a returned result. */
  reasons: string[]
  /** How many factors could judge, for honesty about thin evidence. */
  knownFactors: number
}

/** A factor this sure is worth saying out loud. */
export const REASON_THRESHOLD = 0.7

export function scoreCandidate<S, C>(
  subject: S,
  candidate: C,
  factors: readonly MatchFactor<S, C>[],
): MatchResult<C> {
  let sum = 0
  let weights = 0
  let known = 0
  const reasons: { key: string; strength: number }[] = []
  for (const factor of factors) {
    const result = factor.judge(subject, candidate)
    if (!result.known) continue
    known += 1
    const value = Math.min(1, Math.max(0, result.value))
    sum += value * factor.weight
    weights += factor.weight
    if (result.reason && value >= REASON_THRESHOLD) {
      reasons.push({ key: result.reason, strength: value * factor.weight })
    }
  }
  reasons.sort((a, b) => b.strength - a.strength)
  return {
    candidate,
    score: weights === 0 ? 0 : sum / weights,
    reasons: reasons.map((reason) => reason.key),
    knownFactors: known,
  }
}

/**
 * The best candidates with at least one reason, highest score first; ties
 * keep the input order (callers pass candidates sorted by date).
 */
export function rankCandidates<S, C>(
  subject: S,
  candidates: readonly C[],
  factors: readonly MatchFactor<S, C>[],
  limit: number,
): MatchResult<C>[] {
  return candidates
    .map((candidate, index) => ({ result: scoreCandidate(subject, candidate, factors), index }))
    .filter(({ result }) => result.reasons.length > 0)
    .sort((a, b) => b.result.score - a.result.score || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map(({ result }) => result)
}
