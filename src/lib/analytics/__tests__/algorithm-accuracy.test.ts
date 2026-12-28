/**
 * Tests for the algorithm accuracy report
 *
 * Covers: score tier assignment, conflict rate per tier, prediction accuracy,
 * satisfaction correlation, and average score comparison.
 */

import { accuracyOf } from '../algorithm-accuracy'

// =============================================================================
// MOCKS
// =============================================================================

const mockPlacementFindMany = vi.fn()
const mockIncidentFindMany = vi.fn()

/** The report over single placements: each is a group of its own. */
async function report() {
  const placements: ReturnType<typeof makePlacement>[] = await mockPlacementFindMany()
  const incidents: { predictable: boolean | null }[] = await mockIncidentFindMany()
  const said = (answer: boolean | null) =>
    incidents.filter((row) => row.predictable === answer).length
  return accuracyOf(
    placements.map((row) => {
      const rated = row.checkIns.filter((answer) => answer.roommateRelations !== null)
      return {
        score: row.compatibilityScore,
        conflict: row.endReason === 'CONFLICT',
        predicted: row.wasPredictable === true,
        placements: 1,
        days: row.endDate ? (row.endDate.getTime() - row.startDate.getTime()) / 86_400_000 : 0,
        dated: row.endDate ? 1 : 0,
        satisfaction: row.checkIns.reduce((sum, answer) => sum + answer.overallSatisfaction, 0),
        checkIns: row.checkIns.length,
        roommates: rated.reduce((sum, answer) => sum + answer.roommateRelations!, 0),
        roommateAnswers: rated.length,
      }
    }),
    { predictable: said(true), unpredictable: said(false), unmarked: said(null) },
  )
}

// =============================================================================
// HELPERS
// =============================================================================

function makePlacement(overrides: {
  id?: string
  compatibilityScore?: number | null
  endReason?: string
  wasPredictable?: boolean | null
  checkIns?: { overallSatisfaction: number; roommateRelations: number | null }[]
  startDate?: Date
  endDate?: Date | null
}) {
  return {
    id: overrides.id ?? 'p-1',
    compatibilityScore: overrides.compatibilityScore ?? null,
    startDate: overrides.startDate ?? new Date('2026-01-01'),
    endDate: overrides.endDate ?? new Date('2026-03-01'),
    endReason: overrides.endReason ?? 'NATURAL',
    conflictGap: null,
    wasPredictable: overrides.wasPredictable ?? null,
    satisfactionRating: null,
    checkIns: overrides.checkIns ?? [],
  }
}

// =============================================================================
// TESTS
// =============================================================================

describe('accuracyOf', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPlacementFindMany.mockResolvedValue([])
    mockIncidentFindMany.mockResolvedValue([])
  })

  // ── Empty state ───────────────────────────────────────────────────────────

  test('returns zeroed report when no ended placements exist', async () => {
    const result = await report()

    expect(result.totalEndedPlacements).toBe(0)
    expect(result.totalWithScores).toBe(0)
    expect(result.avgScoreConflictEnds).toBeNull()
    expect(result.avgScoreSuccessfulEnds).toBeNull()
    expect(result.predictionAccuracy.accuracy).toBeNull()
    // All tiers should have 0 placements
    expect(result.tieredAccuracy.every((t) => t.totalPlacements === 0)).toBe(true)
  })

  test('returns 5 tiers always', async () => {
    const result = await report()

    expect(result.tieredAccuracy).toHaveLength(5)
    expect(result.tieredAccuracy.map((t) => t.tier)).toEqual([
      'critical',
      'low',
      'medium',
      'good',
      'excellent',
    ])
  })

  // ── Score tier assignment ─────────────────────────────────────────────────

  test('assigns placements to correct score tiers', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 10 }), // critical (0-19)
      makePlacement({ id: 'p2', compatibilityScore: 25 }), // low (20-39)
      makePlacement({ id: 'p3', compatibilityScore: 50 }), // medium (40-59)
      makePlacement({ id: 'p4', compatibilityScore: 70 }), // good (60-79)
      makePlacement({ id: 'p5', compatibilityScore: 90 }), // excellent (80+)
    ])

    const result = await report()
    const byTier = Object.fromEntries(result.tieredAccuracy.map((t) => [t.tier, t]))

    expect(byTier.critical.totalPlacements).toBe(1)
    expect(byTier.low.totalPlacements).toBe(1)
    expect(byTier.medium.totalPlacements).toBe(1)
    expect(byTier.good.totalPlacements).toBe(1)
    expect(byTier.excellent.totalPlacements).toBe(1)
  })

  test('placements without a score are excluded from tier analysis', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: null }),
      makePlacement({ id: 'p2', compatibilityScore: 75 }),
    ])

    const result = await report()

    expect(result.totalEndedPlacements).toBe(2)
    expect(result.totalWithScores).toBe(1)
  })

  // ── Conflict rate ─────────────────────────────────────────────────────────

  test('calculates conflict rate per tier correctly', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 85, endReason: 'CONFLICT' }),
      makePlacement({ id: 'p2', compatibilityScore: 90, endReason: 'NATURAL' }),
      makePlacement({ id: 'p3', compatibilityScore: 92, endReason: 'NATURAL' }),
      makePlacement({ id: 'p4', compatibilityScore: 88, endReason: 'NATURAL' }),
    ])

    const result = await report()
    const excellent = result.tieredAccuracy.find((t) => t.tier === 'excellent')!

    expect(excellent.totalPlacements).toBe(4)
    expect(excellent.conflictEnds).toBe(1)
    expect(excellent.conflictRate).toBe(25) // 1/4 = 25%
  })

  test('conflict rate is 0 when no conflicts in tier', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 85, endReason: 'NATURAL' }),
    ])

    const result = await report()
    const excellent = result.tieredAccuracy.find((t) => t.tier === 'excellent')!

    expect(excellent.conflictRate).toBe(0)
  })

  // ── Average satisfaction ──────────────────────────────────────────────────

  test('calculates average satisfaction from check-ins across tier', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({
        id: 'p1',
        compatibilityScore: 85,
        checkIns: [
          { overallSatisfaction: 5, roommateRelations: 5 },
          { overallSatisfaction: 3, roommateRelations: null },
        ],
      }),
    ])

    const result = await report()
    const excellent = result.tieredAccuracy.find((t) => t.tier === 'excellent')!

    expect(excellent.avgSatisfaction).toBe(4) // (5+3)/2 = 4.0
  })

  test('avgSatisfaction is null when no check-ins exist in tier', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 85, checkIns: [] }),
    ])

    const result = await report()
    const excellent = result.tieredAccuracy.find((t) => t.tier === 'excellent')!

    expect(excellent.avgSatisfaction).toBeNull()
  })

  // ── Average duration ──────────────────────────────────────────────────────

  test('calculates average duration in days', async () => {
    const start = new Date('2026-01-01')
    const end = new Date('2026-01-11') // 10 days

    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 85, startDate: start, endDate: end }),
    ])

    const result = await report()
    const excellent = result.tieredAccuracy.find((t) => t.tier === 'excellent')!

    expect(excellent.avgDurationDays).toBe(10)
  })

  // ── Score comparison: conflict vs successful ──────────────────────────────

  test('reports lower avg score for conflict ends than successful ends', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 30, endReason: 'CONFLICT' }),
      makePlacement({ id: 'p2', compatibilityScore: 90, endReason: 'NATURAL' }),
      makePlacement({ id: 'p3', compatibilityScore: 80, endReason: 'NATURAL' }),
    ])

    const result = await report()

    expect(result.avgScoreConflictEnds).toBe(30)
    expect(result.avgScoreSuccessfulEnds).toBe(85) // (90+80)/2
  })

  test('avgScoreConflictEnds is null when no conflict ends exist', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 80, endReason: 'NATURAL' }),
    ])

    const result = await report()

    expect(result.avgScoreConflictEnds).toBeNull()
    expect(result.avgScoreSuccessfulEnds).toBe(80)
  })

  // ── Prediction accuracy ───────────────────────────────────────────────────

  test('counts predictable, unpredictable, and unmarked incidents', async () => {
    mockIncidentFindMany.mockResolvedValue([
      { predictable: true },
      { predictable: true },
      { predictable: false },
      { predictable: null },
    ])

    const result = await report()

    expect(result.predictionAccuracy.predictableConflicts).toBe(2)
    expect(result.predictionAccuracy.unpredictableConflicts).toBe(1)
    expect(result.predictionAccuracy.unmarked).toBe(1)
  })

  test('calculates prediction accuracy as % of conflict-end placements that were flagged', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({
        id: 'p1',
        compatibilityScore: 30,
        endReason: 'CONFLICT',
        wasPredictable: true,
      }),
      makePlacement({
        id: 'p2',
        compatibilityScore: 25,
        endReason: 'CONFLICT',
        wasPredictable: false,
      }),
      makePlacement({
        id: 'p3',
        compatibilityScore: 20,
        endReason: 'CONFLICT',
        wasPredictable: null,
      }),
    ])

    const result = await report()

    // 1 of 3 conflict ends was predicted → 33%
    expect(result.predictionAccuracy.accuracy).toBe(33)
  })

  test('prediction accuracy is null when no conflict-end placements with scores', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({ id: 'p1', compatibilityScore: 80, endReason: 'NATURAL' }),
    ])

    const result = await report()

    expect(result.predictionAccuracy.accuracy).toBeNull()
  })

  // ── Satisfaction correlation ──────────────────────────────────────────────

  test('satisfaction correlation has 5 tiers with correct scoreRange', async () => {
    const result = await report()
    const ranges = Object.fromEntries(
      result.satisfactionCorrelation.map((t) => [t.tier, t.scoreRange]),
    )

    expect(ranges.critical).toBe('0-19')
    expect(ranges.low).toBe('20-39')
    expect(ranges.medium).toBe('40-59')
    expect(ranges.good).toBe('60-79')
    expect(ranges.excellent).toBe('80-100')
  })

  test('avgRoommateRelations only averages non-null values', async () => {
    mockPlacementFindMany.mockResolvedValue([
      makePlacement({
        id: 'p1',
        compatibilityScore: 85,
        checkIns: [
          { overallSatisfaction: 4, roommateRelations: 5 },
          { overallSatisfaction: 3, roommateRelations: null }, // excluded from roommate avg
        ],
      }),
    ])

    const result = await report()
    const excellent = result.satisfactionCorrelation.find((t) => t.tier === 'excellent')!

    expect(excellent.avgRoommateRelations).toBe(5) // only the non-null value
    expect(excellent.avgSatisfaction).toBe(3.5) // (4+3)/2
    expect(excellent.checkInCount).toBe(2)
  })
})
