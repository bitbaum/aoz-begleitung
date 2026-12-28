/**
 * Unit-level analytics and historical metrics
 *
 * Provides context about unit performance for matching decisions
 */

import { and, count, eq, gte, inArray, isNotNull, lte, sql } from 'drizzle-orm'
import { db, housingUnit, incident, placement } from '@/lib/db'
import { getDateDaysAgo, zurichMonthKey } from '@/lib/utils'
import { residentIdInWorld, unitWorldFilter, type WorldViewer } from '@/lib/simulation/world'

export interface UnitMetrics {
  unitId: string
  unitCode: string

  // Historical performance
  conflictRate: number // Conflicts per month (last 6 months)
  recentConflicts: number // Count in last 30 days
  totalConflicts: number // All-time count

  // Stability metrics
  avgPlacementDuration: number // Days residents stay
  turnoverRate: number // % of placements that ended early
  successRate: number // % of placements that lasted 6+ months

  // Current state
  currentOccupancy: number // How many residents now
  occupancyRate: number // % of beds filled

  // Quality indicators
  avgSatisfaction: number | null // From check-ins (1-5)
  incidentFreeMonths: number // Consecutive months without incidents

  // Classification
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  label: string // "Stable", "Improving", "Concerning", etc.
}

/** How much trouble a home has had: conflicts per month over half a year, and lately. */
function riskLevelOf(conflictRate: number, recentConflicts: number): UnitMetrics['riskLevel'] {
  if (conflictRate >= 3) return 'CRITICAL'
  if (conflictRate >= 2 || recentConflicts >= 3) return 'HIGH'
  if (conflictRate >= 1 || recentConflicts >= 2) return 'MEDIUM'
  return 'LOW'
}

/**
 * The risk level of many homes at once, for ranking them. Homes without a
 * conflict in half a year are not in the answer: their level is LOW.
 */
export async function unitRiskLevels(
  unitIds: readonly string[],
): Promise<Map<string, UnitMetrics['riskLevel']>> {
  if (unitIds.length === 0) return new Map()
  const rows = await db
    .select({
      unitId: incident.housingUnitId,
      conflicts: count(),
      recent:
        sql<number>`count(*) filter (where ${gte(incident.date, getDateDaysAgo(30))})`.mapWith(
          Number,
        ),
    })
    .from(incident)
    .where(
      and(
        inArray(incident.housingUnitId, [...unitIds]),
        eq(incident.category, 'INTERPERSONAL'),
        gte(incident.date, getDateDaysAgo(180)),
      ),
    )
    .groupBy(incident.housingUnitId)
  return new Map(rows.map((row) => [row.unitId, riskLevelOf(row.conflicts / 6, row.recent)]))
}

/**
 * Calculate comprehensive metrics for a housing unit. A unit of the other
 * world reads as not found.
 */
export async function calculateUnitMetrics(
  unitId: string,
  viewer: WorldViewer | null | undefined,
): Promise<UnitMetrics> {
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000)

  // Fetch unit with related data
  const unit = await db.query.housingUnit.findFirst({
    where: and(eq(housingUnit.id, unitId), unitWorldFilter(viewer)),
    with: {
      placements: {
        where: gte(placement.startDate, sixMonthsAgo),
        with: {
          checkIns: {
            columns: {
              overallSatisfaction: true,
            },
          },
        },
      },
      incidents: {
        where: and(eq(incident.category, 'INTERPERSONAL'), gte(incident.date, sixMonthsAgo)),
      },
    },
  })

  if (!unit) {
    throw new Error(`Unit ${unitId} not found`)
  }

  // Calculate conflict rate (per month over last 6 months)
  const monthsSinceOldest = 6
  const conflictRate = unit.incidents.length / monthsSinceOldest

  // Recent conflicts (last 30 days)
  const recentConflicts = unit.incidents.filter((i) => new Date(i.date) >= thirtyDaysAgo).length

  // Total conflicts (all incidents)
  const totalConflicts = await db.$count(
    incident,
    and(eq(incident.housingUnitId, unitId), eq(incident.category, 'INTERPERSONAL')),
  )

  // Placement duration analysis
  const endedPlacements = unit.placements.filter((p) => p.endDate !== null)
  const avgDuration =
    endedPlacements.length > 0
      ? endedPlacements.reduce((sum, p) => {
          const duration =
            (new Date(p.endDate!).getTime() - new Date(p.startDate).getTime()) /
            (1000 * 60 * 60 * 24)
          return sum + duration
        }, 0) / endedPlacements.length
      : 0

  // Success rate (6+ months)
  const successfulPlacements = endedPlacements.filter((p) => {
    const duration =
      (new Date(p.endDate!).getTime() - new Date(p.startDate).getTime()) / (1000 * 60 * 60 * 24)
    return duration >= 180 // 6 months
  })
  const successRate =
    endedPlacements.length > 0 ? (successfulPlacements.length / endedPlacements.length) * 100 : 100 // No data = assume good

  // Turnover rate (ended due to conflict)
  const conflictEnds = endedPlacements.filter(
    (p) => p.endReason === 'CONFLICT' || p.endReason === 'REQUEST',
  )
  const turnoverRate =
    endedPlacements.length > 0 ? (conflictEnds.length / endedPlacements.length) * 100 : 0

  // Current occupancy
  const activePlacements = await db.$count(
    placement,
    and(eq(placement.housingUnitId, unitId), eq(placement.status, 'ACTIVE')),
  )
  const occupancyRate = (activePlacements / unit.totalBeds) * 100

  // Average satisfaction from check-ins
  const allCheckIns = unit.placements.flatMap((p) => p.checkIns)
  const avgSatisfaction =
    allCheckIns.length > 0
      ? allCheckIns.reduce((sum, c) => sum + c.overallSatisfaction, 0) / allCheckIns.length
      : null

  // Incident-free months — one query, bucketed in JS in Zurich timezone.
  // Was 12 sequential counts per call (worst-case N+1 in matching page).
  const monthsToCheck = 12
  const monthsWindowStart = new Date(now.getFullYear(), now.getMonth() - monthsToCheck, 1)
  const interpersonalIncidents = await db.query.incident.findMany({
    where: and(
      eq(incident.housingUnitId, unitId),
      eq(incident.category, 'INTERPERSONAL'),
      gte(incident.date, monthsWindowStart),
    ),
    columns: { date: true },
  })

  const monthsWithIncidents = new Set(interpersonalIncidents.map((i) => zurichMonthKey(i.date)))
  let incidentFreeMonths = 0
  for (let i = 0; i < monthsToCheck; i++) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = zurichMonthKey(monthDate)
    if (monthsWithIncidents.has(key)) break
    incidentFreeMonths++
  }

  const riskLevel = riskLevelOf(conflictRate, recentConflicts)

  // Generate label
  let label: string
  if (incidentFreeMonths >= 6) {
    label = 'Sehr stabil'
  } else if (incidentFreeMonths >= 3) {
    label = 'Stabil'
  } else if (
    recentConflicts <
    unit.incidents.filter((i) => {
      const twoMonthsAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000)
      return new Date(i.date) >= twoMonthsAgo && new Date(i.date) < thirtyDaysAgo
    }).length
  ) {
    label = 'Verbesserung'
  } else if (recentConflicts > 2) {
    label = 'Kritisch'
  } else if (conflictRate > 1) {
    label = 'Beobachten'
  } else {
    label = 'Normal'
  }

  return {
    unitId,
    unitCode: unit.code,
    conflictRate: Math.round(conflictRate * 10) / 10,
    recentConflicts,
    totalConflicts,
    avgPlacementDuration: Math.round(avgDuration),
    turnoverRate: Math.round(turnoverRate),
    successRate: Math.round(successRate),
    currentOccupancy: activePlacements,
    occupancyRate: Math.round(occupancyRate),
    avgSatisfaction: avgSatisfaction ? Math.round(avgSatisfaction * 10) / 10 : null,
    incidentFreeMonths,
    riskLevel,
    label,
  }
}

/**
 * Get success rate for placements with similar compatibility scores, among
 * the viewer's world's placements.
 */
export async function getSimilarPlacementSuccessRate(
  compatibilityScore: number,
  range: number,
  viewer: WorldViewer | null | undefined,
): Promise<{
  successRate: number
  totalPlacements: number
  successfulPlacements: number
}> {
  const [{ total, successful }] = await db
    .select({
      total: count(),
      // Half a year or longer, and not ended by a conflict.
      successful:
        sql<number>`count(*) filter (where ${placement.endDate} - ${placement.startDate} >= interval '180 days' and ${placement.endReason} is distinct from 'CONFLICT')`.mapWith(
          Number,
        ),
    })
    .from(placement)
    .where(
      and(
        gte(placement.compatibilityScore, compatibilityScore - range),
        lte(placement.compatibilityScore, compatibilityScore + range),
        isNotNull(placement.endDate),
        residentIdInWorld(viewer, placement.residentId),
      ),
    )
  return {
    successRate: total === 0 ? 0 : Math.round((successful / total) * 100),
    totalPlacements: total,
    successfulPlacements: successful,
  }
}
