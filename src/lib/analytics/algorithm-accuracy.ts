/**
 * Algorithm Accuracy Tracking
 *
 * Compares compatibility predictions with actual outcomes
 * to measure and improve the matching algorithm.
 *
 * Answers: "Does higher compatibility actually lead to better outcomes?"
 */

import { and, count, eq, ne, sql, sum, type SQL } from 'drizzle-orm'
import { db, incident, placement, satisfactionCheckIn } from '@/lib/db'
import { residentIdInWorld, unitIdInWorld, type WorldViewer } from '@/lib/simulation/world'
import { SCORE_THRESHOLDS } from '@/lib/config/thresholds'

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface TierAccuracy {
  tier: string
  label: string
  totalPlacements: number
  conflictEnds: number
  conflictRate: number // 0-100%
  avgSatisfaction: number | null // 1-5
  avgDurationDays: number | null
}

export interface PredictionAccuracy {
  predictableConflicts: number // incidents marked predictable=true
  unpredictableConflicts: number // incidents marked predictable=false
  unmarked: number // incidents where predictable is null
  accuracy: number | null // % of ended-with-conflict that were predicted
}

export interface SatisfactionCorrelation {
  tier: string
  label: string
  scoreRange: string
  avgSatisfaction: number | null
  avgRoommateRelations: number | null
  placementCount: number
  checkInCount: number
}

export interface AlgorithmAccuracyReport {
  totalEndedPlacements: number
  totalWithScores: number
  tieredAccuracy: TierAccuracy[]
  predictionAccuracy: PredictionAccuracy
  satisfactionCorrelation: SatisfactionCorrelation[]
  avgScoreConflictEnds: number | null
  avgScoreSuccessfulEnds: number | null
}

// ─────────────────────────────────────────────────────────────────────────────
// Score Tiers
// ─────────────────────────────────────────────────────────────────────────────

const TIERS = [
  { tier: 'critical', label: 'Kritisch', min: 0, max: SCORE_THRESHOLDS.low },
  { tier: 'low', label: 'Niedrig', min: SCORE_THRESHOLDS.low, max: SCORE_THRESHOLDS.moderate },
  { tier: 'medium', label: 'Mittel', min: SCORE_THRESHOLDS.moderate, max: SCORE_THRESHOLDS.good },
  { tier: 'good', label: 'Gut', min: SCORE_THRESHOLDS.good, max: SCORE_THRESHOLDS.excellent },
  { tier: 'excellent', label: 'Sehr gut', min: SCORE_THRESHOLDS.excellent, max: 101 },
]

// ─────────────────────────────────────────────────────────────────────────────
// Main Function
// ─────────────────────────────────────────────────────────────────────────────

/** Ended placements that are alike: the same score, the same outcome. */
export interface OutcomeGroup {
  score: number | null
  conflict: boolean
  predicted: boolean
  placements: number
  /** Days lived there, over the placements with an end date. */
  days: number
  dated: number
  satisfaction: number
  checkIns: number
  roommates: number
  roommateAnswers: number
}

/** Conflicts by whether staff said they could have been foreseen. */
export interface ForeseenCounts {
  predictable: number
  unpredictable: number
  unmarked: number
}

/**
 * How the scores held up, for the viewer's world: higher scores against
 * conflicts, satisfaction and how long people stayed.
 */
export async function calculateAlgorithmAccuracy(
  viewer: WorldViewer | null | undefined,
): Promise<AlgorithmAccuracyReport> {
  const answers = db
    .select({
      placementId: satisfactionCheckIn.placementId,
      satisfaction: sum(satisfactionCheckIn.overallSatisfaction).as('satisfaction'),
      checkIns: count().as('check_ins'),
      roommates: sum(satisfactionCheckIn.roommateRelations).as('roommates'),
      roommateAnswers: count(satisfactionCheckIn.roommateRelations).as('roommate_answers'),
    })
    .from(satisfactionCheckIn)
    .groupBy(satisfactionCheckIn.placementId)
    .as('answers')
  const conflict = sql<boolean>`coalesce(${placement.endReason} = 'CONFLICT', false)`
  const predicted = sql<boolean>`coalesce(${placement.wasPredictable}, false)`
  const added = (column: SQL | SQL.Aliased) =>
    sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number)

  const [groups, foreseen] = await Promise.all([
    db
      .select({
        score: placement.compatibilityScore,
        conflict,
        predicted,
        placements: count(),
        days: added(sql`extract(epoch from ${placement.endDate} - ${placement.startDate}) / 86400`),
        dated: count(placement.endDate),
        satisfaction: added(answers.satisfaction),
        checkIns: added(answers.checkIns),
        roommates: added(answers.roommates),
        roommateAnswers: added(answers.roommateAnswers),
      })
      .from(placement)
      .leftJoin(answers, eq(answers.placementId, placement.id))
      .where(and(ne(placement.status, 'ACTIVE'), residentIdInWorld(viewer, placement.residentId)))
      .groupBy(placement.compatibilityScore, conflict, predicted),
    db
      .select({ predictable: incident.predictable, n: count() })
      .from(incident)
      .where(
        and(eq(incident.category, 'INTERPERSONAL'), unitIdInWorld(viewer, incident.housingUnitId)),
      )
      .groupBy(incident.predictable),
  ])
  const said = (answer: boolean | null) =>
    foreseen.find((row) => row.predictable === answer)?.n ?? 0
  return accuracyOf(groups, {
    predictable: said(true),
    unpredictable: said(false),
    unmarked: said(null),
  })
}

/** The report from the groups. Pure, so the arithmetic is a test. */
export function accuracyOf(
  groups: readonly OutcomeGroup[],
  foreseen: ForeseenCounts,
): AlgorithmAccuracyReport {
  type Amount = Exclude<keyof OutcomeGroup, 'score' | 'conflict' | 'predicted'>
  const total = (rows: readonly OutcomeGroup[], amount: Amount) =>
    rows.reduce((all, row) => all + row[amount], 0)
  const mean = (sum: number, n: number, digits = 0) =>
    n > 0 ? Math.round((sum / n) * 10 ** digits) / 10 ** digits : null
  const meanScore = (rows: readonly OutcomeGroup[]) =>
    mean(
      rows.reduce((all, row) => all + row.score! * row.placements, 0),
      total(rows, 'placements'),
    )

  const scored = groups.filter((row) => row.score !== null)
  const conflicts = scored.filter((row) => row.conflict)
  const tiers = TIERS.map((tier) => ({
    ...tier,
    rows: scored.filter((row) => row.score! >= tier.min && row.score! < tier.max),
  }))

  return {
    totalEndedPlacements: total(groups, 'placements'),
    totalWithScores: total(scored, 'placements'),
    tieredAccuracy: tiers.map(({ tier, label, rows }) => {
      const placements = total(rows, 'placements')
      const conflictEnds = total(
        rows.filter((row) => row.conflict),
        'placements',
      )
      return {
        tier,
        label,
        totalPlacements: placements,
        conflictEnds,
        conflictRate: placements > 0 ? Math.round((conflictEnds / placements) * 100) : 0,
        avgSatisfaction: mean(total(rows, 'satisfaction'), total(rows, 'checkIns'), 1),
        avgDurationDays: mean(total(rows, 'days'), total(rows, 'dated')),
      }
    }),
    predictionAccuracy: {
      predictableConflicts: foreseen.predictable,
      unpredictableConflicts: foreseen.unpredictable,
      unmarked: foreseen.unmarked,
      accuracy: mean(
        total(
          conflicts.filter((row) => row.predicted),
          'placements',
        ) * 100,
        total(conflicts, 'placements'),
      ),
    },
    satisfactionCorrelation: tiers.map(({ tier, label, min, max, rows }) => ({
      tier,
      label,
      scoreRange: `${min}-${max - 1}`,
      avgSatisfaction: mean(total(rows, 'satisfaction'), total(rows, 'checkIns'), 1),
      avgRoommateRelations: mean(total(rows, 'roommates'), total(rows, 'roommateAnswers'), 1),
      placementCount: total(rows, 'placements'),
      checkInCount: total(rows, 'checkIns'),
    })),
    avgScoreConflictEnds: meanScore(conflicts),
    avgScoreSuccessfulEnds: meanScore(scored.filter((row) => !row.conflict)),
  }
}
