/**
 * Unknown is unknown (dogfooding 2026-12-08): the intake forced guesses about
 * a person nobody had met. Every fact may now be null — "noch nicht bekannt"
 * — and the matcher must neither penalise nor reward it, say "unbekannt" in
 * the explanation, and report how many factors were known.
 */
import { calculateCompatibility, UNKNOWN_FACTOR_NOTE } from '../scoring'
import {
  calculateApartmentFit,
  calculateApartmentProfile,
  FIT_CHECKS,
  knownFactorsLabel,
} from '../aggregate'
import type { ResidentProfile } from '../types'
import { makeResident } from './fixtures'

/** A person with only a name: every fact unknown. */
function unknownPerson(id = 'new'): ResidentProfile {
  return {
    id,
    code: `KL-${id}`,
    ageRange: null,
    gender: null,
    familyStatus: null,
    sleepSchedule: null,
    noiseTolerance: null,
    guestTolerance: null,
    cleanlinessPractice: null,
    cleanlinessExpectation: null,
    chaosTolerance: null,
    socialStyle: null,
    languages: [],
    conflictStyle: null,
    smokingStatus: null,
    dietaryNeeds: [],
    mobilityNeeds: null,
    medicalEquipment: null,
    petTolerance: null,
    sharedBathroom: null,
    sharedKitchen: null,
    privacyNeed: null,
    choresContribution: null,
    recyclingKnowledge: null,
    roomSharingStatus: null,
    hasNightDisturbances: null,
    needsQuietEnvironment: null,
    hasSleepEquipment: null,
    supportLevel: 'STANDARD',
  }
}

describe('pairwise score with unknown facts', () => {
  it('a person with only a name gets NO score — not 0, not 100 — and 0 known factors', () => {
    const score = calculateCompatibility(unknownPerson(), makeResident())
    expect(score.overall).toBeNull()
    expect(score.lifestyle).toBeNull()
    expect(score.social).toBeNull()
    expect(score.practical).toBeNull()
    expect(score.risk).toBe(0)
    expect(score.known).toBe(0)
    expect(score.total).toBeGreaterThan(0)
    expect(score.concerns).toEqual([])
  })

  it('an unknown factor neither penalises nor rewards: the score equals the known factors alone', () => {
    const known = makeResident({ sleepSchedule: 'EARLY_BIRD' })
    const other = makeResident({ id: 'b', sleepSchedule: 'NIGHT_OWL' })
    const withSleep = calculateCompatibility(known, other)
    const unknownSleep = calculateCompatibility(makeResident({ sleepSchedule: null }), other)
    // The mismatch costs points when known…
    expect(withSleep.overall!).toBeLessThan(unknownSleep.overall!)
    // …but unknown is not treated as a perfect match either: a matching
    // schedule scores higher than an unknown one only when it IS known.
    const matching = calculateCompatibility(makeResident({ sleepSchedule: 'NIGHT_OWL' }), other)
    expect(matching.lifestyle!).toBeGreaterThanOrEqual(unknownSleep.lifestyle!)
    expect(unknownSleep.known).toBe(unknownSleep.total - 1)
    expect(unknownSleep.unknownFactors).toEqual(['sleep_schedule'])
  })

  it('an unknown factor is excluded from the average, not scored as a middle value', () => {
    const a = makeResident({ noiseTolerance: 5 })
    const b = makeResident({ id: 'b', noiseTolerance: 5 })
    const unknownA = makeResident({ noiseTolerance: null })
    // Both known and equal → 100 on that factor. Unknown → left out. With every
    // other factor identical, the lifestyle score must be the same both ways.
    expect(calculateCompatibility(unknownA, b).lifestyle).toBe(
      calculateCompatibility(a, b).lifestyle,
    )
  })

  it('an unknown smoker is not a smoker: no smoking risk, no concern', () => {
    const score = calculateCompatibility(
      makeResident({ smokingStatus: null }),
      makeResident({ id: 'b', smokingStatus: 'NON_SMOKER' }),
    )
    expect(score.concerns.join(' ')).not.toMatch(/Raucher/)
    expect(score.risk).toBe(0)
  })

  it('unrecorded languages are not a language barrier', () => {
    const score = calculateCompatibility(
      makeResident({ languages: [] }),
      makeResident({ id: 'b', languages: ['Arabic'] }),
    )
    expect(score.concerns).not.toContain('Keine gemeinsame Sprache - Kommunikation schwierig')
    expect(score.unknownFactors).toContain('language')
  })
})

describe('unit fit with unknown facts', () => {
  const flat = calculateApartmentProfile([
    makeResident({ id: 'x', sleepSchedule: 'EARLY_BIRD', smokingStatus: 'NON_SMOKER' }),
  ])

  it('says how many factors were known, and names the unknown ones', () => {
    const fit = calculateApartmentFit(unknownPerson(), flat)
    expect(fit.totalFactors).toBe(FIT_CHECKS.length)
    expect(fit.knownFactors).toBe(0)
    expect(fit.unknownFactors).toContain('Schlafrhythmus')
    expect(knownFactorsLabel(fit)).toBe(`0 von ${FIT_CHECKS.length} Faktoren bekannt`)
    expect(fit.conflicts).toEqual([])
  })

  it('a fully known person is compared on every factor', () => {
    const fit = calculateApartmentFit(makeResident({ needsQuietEnvironment: true }), flat)
    expect(fit.knownFactors).toBe(FIT_CHECKS.length)
    expect(fit.unknownFactors).toEqual([])
  })

  it('an unknown flatmate fact is left out of the flat aggregate, not averaged as a 3', () => {
    const profile = calculateApartmentProfile([
      makeResident({ id: 'a', noiseTolerance: 5 }),
      makeResident({ id: 'b', noiseTolerance: null }),
    ])
    expect(profile.avgNoiseTolerance).toBe(5)
  })

  it('an unknown sleep schedule raises no sleep conflict', () => {
    const fit = calculateApartmentFit(makeResident({ sleepSchedule: null }), flat)
    expect(fit.conflicts.some((c) => c.attribute === 'sleepSchedule')).toBe(false)
    expect(fit.unknownFactors).toEqual(['Schlafrhythmus'])
  })
})

it('the explanation calls an unknown factor "unbekannt"', () => {
  expect(UNKNOWN_FACTOR_NOTE).toBe('unbekannt')
})
