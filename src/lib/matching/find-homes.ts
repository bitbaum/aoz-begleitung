/** The homes that suit one person best, with every reason for their order. */
import { logger } from '@/lib/logger'
import {
  calculateUnitMetrics,
  getSimilarPlacementSuccessRate,
  unitRiskLevels,
  type UnitMetrics,
} from '@/lib/analytics/unit-metrics'
import { calculateCompatibility, getUnitFitConcerns } from '@/lib/compatibility'
import { calculateApartmentFit, calculateApartmentProfile } from '@/lib/compatibility/aggregate'
import { toResidentProfile } from '@/lib/compatibility/convert'
import { bestRoomFit } from '@/lib/compatibility/room-fit'
import { validateScoreForDiscrimination } from '@/lib/compatibility/safeguards'
import type { Resident } from '@/lib/db'
import { linkedHomesOf, togetherUnits } from '@/lib/housing-ops/resident-links'
import type { WorldViewer } from '@/lib/simulation/world'
import { bestOf, homesInStretches, withFreeBed } from './candidates'
import { rankingFactors, rankingScore, type RankingInput } from './ranking'
import type { MatchResult, MatchUnit } from './types'

/** Similar placements are those whose score was at most this far away. */
const SIMILAR_SCORE_RANGE = 10

export async function findHomesFor(
  viewer: WorldViewer,
  person: Resident,
  limit: number,
): Promise<MatchResult[]> {
  // «Zieht zusammen mit»: the flat a linked person lives in (or is about to
  // move to) ranks first, and is listed even when it is full, with the reason
  // on it, rather than silently missing. @see ./ranking
  const together = togetherUnits(await linkedHomesOf(viewer, person.id))
  const best = await bestOf(
    homesInStretches(withFreeBed(viewer), [...together.keys()]),
    async (units) => {
      const open = units.filter((unit) => unit.status === 'AVAILABLE' || unit.status === 'FULL')
      const risks = await unitRiskLevels(open.map((unit) => unit.id))
      return open.map((unit) => compare(person, unit, risks.get(unit.id) ?? 'LOW', together))
    },
    (a, b) => a.sortScore - b.sortScore,
    limit,
  )
  // The history of a home is for reading, so only for the homes that are shown.
  return Promise.all(best.map((match) => withHistory(match, viewer)))
}

function compare(
  person: Resident,
  unit: MatchUnit,
  riskLevel: UnitMetrics['riskLevel'],
  together: ReadonlyMap<string, string[]>,
): MatchResult {
  const profile = toResidentProfile(person)
  const flatmates = unit.placements.map((one) => one.resident)
  const apartmentProfile = calculateApartmentProfile(flatmates.map(toResidentProfile))
  apartmentProfile.unitId = unit.id
  const apartmentFit = calculateApartmentFit(profile, apartmentProfile)

  const compatibilityDetails = flatmates.map((resident) => ({
    resident,
    score: calculateCompatibility(profile, toResidentProfile(resident)),
  }))
  const { concerns: unitConcerns, hasBlockingIssue } = getUnitFitConcerns(person, unit, {
    includeSharedFacilities: true,
  })
  const spoken = new Set(flatmates.flatMap((resident) => resident.languages ?? []))
  const sharedLanguageCount = (person.languages ?? []).filter((one) => spoken.has(one)).length
  const totalRoommateConcerns = compatibilityDetails.reduce(
    (sum, { score }) => sum + (score.concerns?.length ?? 0),
    0,
  )
  const roomFit = bestRoomFit(person, unit.spots)

  const ranking: RankingInput = {
    movesTogetherWith: together.get(unit.id) ?? [],
    movesTogetherUnitFull: unit.placements.length >= unit.totalBeds,
    hasBlockingIssue,
    blockingConflicts: apartmentFit.conflicts.filter((c) => c.severity === 'BLOCKING').length,
    roomBlocking: !!roomFit?.blocking,
    highConflicts: apartmentFit.conflicts.filter((c) => c.severity === 'HIGH').length,
    riskLevel,
    unitConcerns: unitConcerns.length,
    roommateConcerns: totalRoommateConcerns,
    unscorableRoom: !!roomFit && roomFit.score === null,
    // The ranking's stand-in for "fit" is the ROOM score wherever a room can be
    // scored, not the apartment score the card headlines. That divergence is
    // why the order needs explaining. @see ./ranking
    fitScore: roomFit?.score ?? apartmentFit.fitScore,
    fitIsRoom: roomFit?.score != null,
    sharedLanguages: sharedLanguageCount,
    isEmptyUnit: flatmates.length === 0,
  }

  return {
    unit,
    apartmentProfile,
    apartmentFit,
    unitMetrics: null,
    realSuccessData: null,
    compatibilityDetails,
    unitConcerns,
    hasBlockingIssue,
    sharedLanguageCount,
    totalRoommateConcerns,
    safeguardWarnings: compatibilityDetails.flatMap(
      ({ resident, score }) =>
        validateScoreForDiscrimination(score, profile, toResidentProfile(resident)).warnings,
    ),
    bestRoomFit: roomFit,
    rankingFactors: rankingFactors(ranking),
    sortScore: rankingScore(ranking),
  }
}

async function withHistory(match: MatchResult, viewer: WorldViewer): Promise<MatchResult> {
  const orNull = <T>(what: string, answer: Promise<T>) =>
    answer.catch(() => {
      logger.warn(`Room search without ${what}`, { unitId: match.unit.id })
      return null
    })
  const [unitMetrics, realSuccessData] = await Promise.all([
    orNull('the home’s history', calculateUnitMetrics(match.unit.id, viewer)),
    orNull(
      'similar placements',
      getSimilarPlacementSuccessRate(match.apartmentFit.fitScore, SIMILAR_SCORE_RANGE, viewer),
    ),
  ])
  return { ...match, unitMetrics, realSuccessData }
}

export interface HomeFit {
  unit: MatchUnit
  fit: MatchResult['apartmentFit']
}

/** The homes `where` allows, by how well this person suits the people there. */
export function homesByFit(
  person: Resident,
  where: Parameters<typeof homesInStretches>[0],
  limit: number,
): Promise<HomeFit[]> {
  const profile = toResidentProfile(person)
  return bestOf(
    homesInStretches(where),
    (units) =>
      units.map((unit) => ({
        unit,
        fit: calculateApartmentFit(
          profile,
          calculateApartmentProfile(unit.placements.map((one) => toResidentProfile(one.resident))),
        ),
      })),
    (a, b) => b.fit.fitScore - a.fit.fitScore,
    limit,
  )
}
