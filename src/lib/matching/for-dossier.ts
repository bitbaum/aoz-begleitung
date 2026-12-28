/** What a person's file says about rooms: where they could move, and who suits them. */
import { and, ne } from 'drizzle-orm'
import type { UnitCompatibilityData } from '@/components/residents/TransferRecommendations'
import { calculateCompatibility } from '@/lib/compatibility'
import { toResidentProfile } from '@/lib/compatibility/convert'
import type { ResidentProfile } from '@/lib/compatibility/types'
import { ASSIGNABLE_SPOT_TYPES } from '@/lib/config/placement-spots'
import { RESIDENT_DETAIL_LABELS as L } from '@/lib/constants'
import { housingUnit, resident, type HousingUnit, type Resident } from '@/lib/db'
import type { WorldViewer } from '@/lib/simulation/world'
import type { UnitWithSpots } from '@/lib/types'
import { bestOf, peopleInStretches, withFreeSpot, withoutRoom } from './candidates'
import { homesByFit } from './find-homes'

/** Homes offered for a move, best first. Five are shown, the rest one tap away. */
const TRANSFER_TARGETS = 50
/** Homes and people suggested for somebody without a room. */
const SUGGESTIONS = 3
const KEY_FACTORS = 3

type Viewer = WorldViewer | null | undefined

export async function transferTargetsFor(
  viewer: Viewer,
  person: Resident,
  currentHomeId: string,
  spotTypes: readonly string[],
): Promise<{ units: UnitWithSpots[]; compatibility: Record<string, UnitCompatibilityData> }> {
  const profile = toResidentProfile(person)
  const best = await homesByFit(
    person,
    and(withFreeSpot(viewer, spotTypes), ne(housingUnit.id, currentHomeId)),
    TRANSFER_TARGETS,
  )
  return {
    units: best.map(({ unit }) => ({
      id: unit.id,
      code: unit.code,
      address: unit.address,
      spots: unit.spots
        .filter((spot) => spot.status === 'AVAILABLE' && spot.type !== 'ROOM')
        .map(({ id, code, type, label }) => ({ id, code, type, label })),
    })),
    compatibility: Object.fromEntries(
      best.map(({ unit, fit }) => [
        unit.id,
        {
          fitScore: fit.fitScore,
          strengths: fit.strengths,
          concerns: fit.warnings,
          residents: unit.placements.map((one) => flatmate(profile, one.resident)),
        },
      ]),
    ),
  }
}

/** One person living there, and in a few words how the two would get on. */
function flatmate(profile: ResidentProfile, other: Resident) {
  const pair = calculateCompatibility(profile, toResidentProfile(other))
  const { lifestyle, social, practical } = pair
  const keyFactors: string[] = []
  // An unknown dimension (null) says nothing either way.
  if (lifestyle !== null && lifestyle >= 70) keyFactors.push(L.lifestyleSimilar)
  else if (lifestyle !== null && lifestyle < 40) keyFactors.push(L.lifestyleDifferent)
  if (social !== null && social >= 70) keyFactors.push(L.socialGood)
  else if (social !== null && social < 40) keyFactors.push(L.socialDifferent)
  if (practical !== null && practical >= 70) keyFactors.push(L.practicalCompat)
  if (pair.known < pair.total) {
    keyFactors.push(`${pair.known} von ${pair.total} Faktoren bekannt`)
  }
  keyFactors.push(...pair.strengths.slice(0, 2))
  return {
    id: other.id,
    code: other.code,
    displayName: other.displayName,
    compatibilityScore: pair.overall === null ? null : Math.round(pair.overall),
    keyFactors: keyFactors.slice(0, KEY_FACTORS),
  }
}

export async function suggestionsWithoutRoom(
  viewer: Viewer,
  person: Resident,
): Promise<{
  homes: { unit: HousingUnit; fitScore: number; residents: number }[]
  people: { resident: Resident; score: number }[]
}> {
  const profile = toResidentProfile(person)
  const [homes, people] = await Promise.all([
    homesByFit(person, withFreeSpot(viewer, ASSIGNABLE_SPOT_TYPES), SUGGESTIONS),
    bestOf(
      peopleInStretches(and(withoutRoom(viewer), ne(resident.id, person.id))),
      (others) =>
        others.flatMap((other) => {
          const score = calculateCompatibility(profile, toResidentProfile(other)).overall
          // Nobody is ranked on facts nobody knows: unscored pairs are left out.
          return score === null ? [] : [{ resident: other, score }]
        }),
      (a, b) => b.score - a.score,
      SUGGESTIONS,
    ),
  ])
  return {
    homes: homes.map(({ unit, fit }) => ({
      unit,
      fitScore: fit.fitScore,
      residents: unit.placements.length,
    })),
    people,
  }
}
