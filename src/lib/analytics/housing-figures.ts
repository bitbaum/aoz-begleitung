/**
 * The housing half of /analytics, counted where the rows are. The page shows
 * sums and shares only, so only sums and shares leave the database.
 */
import { and, count, desc, eq, gte, inArray, ne, sql, sum, type SQL } from 'drizzle-orm'
import { CAPACITY_STATUSES } from '@/lib/config/capacity'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { db, housingUnit, incident, placement, resident, satisfactionCheckIn } from '@/lib/db'
import { checkInQueues } from '@/lib/residents/check-ins'
import {
  residentIdInWorld,
  residentWorldFilter,
  unitIdInWorld,
  unitWorldFilter,
  type WorldViewer,
} from '@/lib/simulation/world'
import { summariseVulnerability } from '@/lib/vulnerability'

const RATINGS = [1, 2, 3, 4, 5] as const
/** Two or less is somebody unhappy with where they live. */
const LOW_RATING = 2
/** Under this the score had warned. */
const LOW_SCORE = 60

const countWhere = (condition: SQL | undefined) =>
  sql<number>`count(*) filter (where ${condition})`.mapWith(Number)

/** Groups as an object, the largest first. */
const byCount = <K extends string>(rows: readonly { key: K | null; n: number }[]) =>
  rows.filter((row): row is { key: K; n: number } => row.key !== null).sort((a, b) => b.n - a.n)

export async function housingFigures(viewer: WorldViewer, since: Date, now: Date) {
  const placementInWorld = residentIdInWorld(viewer, placement.residentId)
  const conflicts = and(
    gte(incident.date, since),
    eq(incident.category, 'INTERPERSONAL'), // only conflicts, not maintenance
    unitIdInWorld(viewer, incident.housingUnitId),
  )
  const ended = and(ne(placement.status, 'ACTIVE'), placementInWorld)
  const conflictEnds = and(ended, eq(placement.endReason, 'CONFLICT'))
  const explained = and(conflictEnds, sql`${placement.conflictGap} is not null`)

  const [
    [beds],
    occupied,
    checkIns,
    types,
    [open],
    hotspots,
    ratings,
    reasons,
    gaps,
    [predicted],
    needs,
  ] = await Promise.all([
    db
      .select({ total: sum(housingUnit.totalBeds).mapWith(Number) })
      .from(housingUnit)
      .where(and(unitWorldFilter(viewer), inArray(housingUnit.status, [...CAPACITY_STATUSES]))),
    db.$count(
      placement,
      and(eq(placement.status, 'ACTIVE'), unitIdInWorld(viewer, placement.housingUnitId)),
    ),
    checkInQueues(viewer, now, { limit: 1 }),
    db
      .select({ key: incident.type, n: count() })
      .from(incident)
      .where(conflicts)
      .groupBy(incident.type),
    db
      .select({ total: count(), unresolved: countWhere(sql`${incident.resolvedAt} is null`) })
      .from(incident)
      .where(conflicts),
    db
      .select({
        count: count(),
        unit: { id: housingUnit.id, code: housingUnit.code, address: housingUnit.address },
      })
      .from(incident)
      .innerJoin(housingUnit, eq(housingUnit.id, incident.housingUnitId))
      .where(conflicts)
      .groupBy(housingUnit.id)
      .orderBy(desc(count()), housingUnit.code)
      .limit(DISPLAY_LIMITS.problemUnits),
    db
      .select({ rating: satisfactionCheckIn.overallSatisfaction, n: count() })
      .from(satisfactionCheckIn)
      .innerJoin(placement, eq(placement.id, satisfactionCheckIn.placementId))
      .where(and(gte(satisfactionCheckIn.createdAt, since), placementInWorld))
      .groupBy(satisfactionCheckIn.overallSatisfaction),
    db
      .select({ key: placement.endReason, n: count() })
      .from(placement)
      .where(ended)
      .groupBy(placement.endReason),
    db
      .select({ key: placement.conflictGap, n: count() })
      .from(placement)
      .where(explained)
      .groupBy(placement.conflictGap),
    db
      .select({
        total: count(),
        yes: countWhere(eq(placement.wasPredictable, true)),
        no: countWhere(eq(placement.wasPredictable, false)),
        lowScore: countWhere(sql`${placement.compatibilityScore} < ${LOW_SCORE}`),
      })
      .from(placement)
      .where(explained),
    // People who need the same are one row: the grounds stay in TypeScript.
    db
      .select({
        people: count(),
        ageRange: resident.ageRange,
        mobilityNeeds: resident.mobilityNeeds,
        medicalEquipment: resident.medicalEquipment,
        hasSleepEquipment: resident.hasSleepEquipment,
        roomSharingStatus: resident.roomSharingStatus,
        needsQuietEnvironment: resident.needsQuietEnvironment,
        supportLevel: resident.supportLevel,
        livingSkillsSupport: resident.livingSkillsSupport,
      })
      .from(resident)
      .where(
        and(inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES]), residentWorldFilter(viewer)),
      )
      .groupBy(
        resident.ageRange,
        resident.mobilityNeeds,
        resident.medicalEquipment,
        resident.hasSleepEquipment,
        resident.roomSharingStatus,
        resident.needsQuietEnvironment,
        resident.supportLevel,
        resident.livingSkillsSupport,
      ),
  ])

  const total = (rows: readonly { n: number }[]) => rows.reduce((all, row) => all + row.n, 0)
  const ratingCounts = RATINGS.map((rating) => ratings.find((row) => row.rating === rating)?.n ?? 0)
  const rated = total(ratings)
  const endReasons = byCount(reasons)
  return {
    totalBeds: beds?.total ?? 0,
    occupiedBeds: occupied,
    overdueCheckIns: checkIns.overdue.total,
    activePlacements: checkIns.people,
    conflicts: {
      total: open?.total ?? 0,
      unresolved: open?.unresolved ?? 0,
      types: byCount(types).slice(0, DISPLAY_LIMITS.topIncidentTypes),
      hotspots,
    },
    satisfaction: {
      total: rated,
      average:
        rated > 0
          ? (ratings.reduce((all, row) => all + row.rating * row.n, 0) / rated).toFixed(1)
          : null,
      counts: ratingCounts,
      low: total(ratings.filter((row) => row.rating <= LOW_RATING)),
    },
    ended: {
      total: total(reasons),
      conflicts: endReasons.find((row) => row.key === 'CONFLICT')?.n ?? 0,
      reasons: endReasons,
      gaps: Object.fromEntries(byCount(gaps).map((row) => [row.key, row.n])),
      explained: predicted?.total ?? 0,
      predictable: predicted?.yes ?? 0,
      unpredictable: predicted?.no ?? 0,
      lowScore: predicted?.lowScore ?? 0,
    },
    vulnerability: summariseVulnerability(needs),
  }
}
