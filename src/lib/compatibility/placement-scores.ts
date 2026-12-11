/**
 * Shared scoring helpers for placement operations
 *
 * Extracted from matching.ts and placements.ts to eliminate duplication.
 * Used by server actions that create or transfer placements.
 */

import { calculateCompatibility } from '@/lib/compatibility'
import { toResidentProfile } from '@/lib/compatibility/convert'
import type { Resident, Placement } from '@/lib/db'

/** Calculate average compatibility scores between a resident and existing placements */
export function calculateAverageScores(
  resident: Resident,
  existingPlacements: (Placement & { resident: Resident })[],
) {
  if (existingPlacements.length === 0) {
    return {
      compatibilityScore: 100,
      lifestyleScore: 100,
      socialScore: 100,
      practicalScore: 100,
      riskScore: 0,
    }
  }

  const residentProfile = toResidentProfile(resident)
  const scores = existingPlacements.map((p) => {
    const otherProfile = toResidentProfile(p.resident)
    return calculateCompatibility(residentProfile, otherProfile)
  })

  return {
    compatibilityScore: meanOfKnown(scores.map((s) => s.overall)),
    lifestyleScore: meanOfKnown(scores.map((s) => s.lifestyle)),
    socialScore: meanOfKnown(scores.map((s) => s.social)),
    practicalScore: meanOfKnown(scores.map((s) => s.practical)),
    riskScore: Math.round(scores.reduce((a, s) => a + s.risk, 0) / scores.length),
  }
}

/** Mean of the known scores; null when none is known (never a stand-in number). */
function meanOfKnown(values: Array<number | null>): number | null {
  const known = values.filter((v): v is number => v !== null)
  return known.length ? Math.round(known.reduce((a, v) => a + v, 0) / known.length) : null
}
