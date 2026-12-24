/**
 * Core compatibility scoring algorithm
 *
 * Calculates how well two residents would live together
 * based on lifestyle, social, and practical factors.
 *
 * v2.0: Research-justified weight adjustments + new factors
 * See algorithm-docs.ts for evidence mapping.
 *
 * v2.1 — UNKNOWN IS UNKNOWN. Every intake fact may be "noch nicht bekannt"
 * (null): an intake for a person nobody has met must not force a guess. A
 * factor where either side is unknown is neither a penalty nor a reward: it
 * is left out of the weighted average, shown as "unbekannt", and counted in
 * `known`/`total` so the fit display can say how much it rests on. A risk
 * fires only on facts that are known.
 */

import { BRAND } from '@/lib/config/brand'
import type {
  ResidentProfile,
  CompatibilityScore,
  CompatibilityWeights,
  DimensionResult,
  FactorResult,
  ConflictStyle,
} from './types'
import { LANGUAGE_LABELS, getLabel } from '@/lib/constants'
import { knownCleanliness, scoreCleanlinessPair } from './cleanliness'
import {
  LIFESTYLE_SCALES,
  SOCIAL_SCALES,
  PRACTICAL_SCALES,
  DIMENSION_WEIGHTS,
  OVERALL_DIMENSION_WEIGHTS,
} from '@/lib/config/scoring-scales'

const DEFAULT_WEIGHTS: CompatibilityWeights = OVERALL_DIMENSION_WEIGHTS

/** The note an unknown factor carries in every explanation. */
export const UNKNOWN_FACTOR_NOTE = 'unbekannt'

type Maybe<T> = T | null | undefined

/** Both sides known, or null. */
function both<T>(a: Maybe<T>, b: Maybe<T>): [T, T] | null {
  return a === null || a === undefined || b === null || b === undefined ? null : [a, b]
}

/** A language list is known when someone recorded at least one language. */
function knownLanguages(langs: Maybe<readonly string[]>): string[] | null {
  return langs && langs.length > 0 ? [...langs] : null
}

function unknownFactor(name: string, weight: number): FactorResult {
  return { name, score: 0, weight, unknown: true, note: UNKNOWN_FACTOR_NOTE }
}

/** Closer 1–5 values = better; unknown when either side is. */
function scaleFactor(
  name: string,
  weight: number,
  a: Maybe<number>,
  b: Maybe<number>,
  perPoint: number,
  noteFrom: (diff: number) => string | undefined = () => undefined,
): FactorResult {
  const pair = both(a, b)
  if (!pair) return unknownFactor(name, weight)
  const diff = Math.abs(pair[0] - pair[1])
  return { name, score: 100 - diff * perPoint, weight, note: noteFrom(diff) }
}

/**
 * Calculate overall compatibility between two residents
 */
export function calculateCompatibility(
  resident1: ResidentProfile,
  resident2: ResidentProfile,
  weights: CompatibilityWeights = DEFAULT_WEIGHTS,
): CompatibilityScore {
  const lifestyle = calculateLifestyleCompatibility(resident1, resident2)
  const social = calculateSocialCompatibility(resident1, resident2)
  const practical = calculatePracticalCompatibility(resident1, resident2)
  const risk = calculateRiskFactors(resident1, resident2)

  // Weighted average over the dimensions that rest on at least one known fact
  // (risk is inverted - lower risk = higher compatibility). With nothing
  // known there is no score: a number would be a verdict about nobody.
  const parts: Array<[number, number]> = []
  if (lifestyle.score !== null) parts.push([lifestyle.score, weights.lifestyle])
  if (social.score !== null) parts.push([social.score, weights.social])
  if (practical.score !== null) parts.push([practical.score, weights.practical])
  const overall =
    parts.length === 0
      ? null
      : Math.round(
          (parts.reduce((sum, [score, w]) => sum + score * w, 0) +
            (100 - risk.score) * weights.risk) /
            (parts.reduce((sum, [, w]) => sum + w, 0) + weights.risk),
        )

  const factors = [...lifestyle.factors, ...social.factors, ...practical.factors]
  const { strengths, concerns, recommendations, predictions } = generateInsights(
    resident1,
    resident2,
    { lifestyle, social, practical, risk },
  )
  const unknownFactors = factors.filter((f) => f.unknown).map((f) => f.name)

  return {
    overall,
    lifestyle: lifestyle.score,
    social: social.score,
    practical: practical.score,
    risk: risk.score,
    known: factors.length - unknownFactors.length,
    total: factors.length,
    unknownFactors,
    strengths,
    concerns,
    recommendations,
    predictions,
  }
}

/**
 * Lifestyle compatibility: sleep, noise, cleanliness, guest tolerance
 */
function calculateLifestyleCompatibility(
  r1: ResidentProfile,
  r2: ResidentProfile,
): DimensionResult {
  const factors: FactorResult[] = []

  // Sleep schedule compatibility
  const sleep = both(r1.sleepSchedule, r2.sleepSchedule)
  if (sleep) {
    const sleepScore = calculateSleepCompatibility(sleep[0], sleep[1])
    factors.push({
      name: 'sleep_schedule',
      score: sleepScore,
      weight: DIMENSION_WEIGHTS.lifestyle.sleepSchedule,
      note: sleepScore < 50 ? 'Unterschiedliche Schlafzeiten' : undefined,
    })
  } else factors.push(unknownFactor('sleep_schedule', DIMENSION_WEIGHTS.lifestyle.sleepSchedule))

  // Noise tolerance (closer values = better)
  factors.push(
    scaleFactor(
      'noise_tolerance',
      DIMENSION_WEIGHTS.lifestyle.noiseTolerance,
      r1.noiseTolerance,
      r2.noiseTolerance,
      LIFESTYLE_SCALES.noiseTolerance,
      (diff) => (diff > 2 ? 'Unterschiedliche Lärmtoleranz' : undefined),
    ),
  )

  // Cleanliness — directional, not an absolute difference. What matters is
  // whether each person's expectation of the other is met, softened by how much
  // disorder they can live with. See lib/compatibility/cleanliness.ts.
  const c1 = knownCleanliness(r1)
  const c2 = knownCleanliness(r2)
  if (c1 && c2) {
    const cleanliness = scoreCleanlinessPair(c1, c2)
    factors.push({
      name: 'cleanliness',
      score: cleanliness.score,
      weight: DIMENSION_WEIGHTS.lifestyle.cleanliness,
      note: cleanliness.note,
    })
  } else factors.push(unknownFactor('cleanliness', DIMENSION_WEIGHTS.lifestyle.cleanliness))

  // Guest tolerance (closer values = better)
  factors.push(
    scaleFactor(
      'guest_tolerance',
      DIMENSION_WEIGHTS.lifestyle.guestTolerance,
      r1.guestTolerance,
      r2.guestTolerance,
      LIFESTYLE_SCALES.guestTolerance,
      (diff) => (diff > 2 ? 'Unterschiedliche Besuchertoleranz' : undefined),
    ),
  )

  return { score: weightedAverage(factors), factors }
}

/**
 * Social compatibility: communication style, language, privacy, conflict resolution
 */
function calculateSocialCompatibility(r1: ResidentProfile, r2: ResidentProfile): DimensionResult {
  const factors: FactorResult[] = []

  // Social style compatibility
  const style = both(r1.socialStyle, r2.socialStyle)
  factors.push(
    style
      ? {
          name: 'social_style',
          score: calculateSocialStyleCompatibility(style[0], style[1]),
          weight: DIMENSION_WEIGHTS.social.socialStyle,
        }
      : unknownFactor('social_style', DIMENSION_WEIGHTS.social.socialStyle),
  )

  // Language overlap (enhanced with lingua franca support)
  const langs = both(knownLanguages(r1.languages), knownLanguages(r2.languages))
  if (langs) {
    const sharedLanguages = langs[0].filter((l) => langs[1].includes(l))
    const languageScore = calculateLanguageScore(langs[0], langs[1], sharedLanguages)
    factors.push({
      name: 'language',
      score: languageScore,
      weight: DIMENSION_WEIGHTS.social.language,
      note:
        languageScore < 50
          ? 'Kommunikation könnte schwierig sein'
          : languageScore === 100
            ? `Gemeinsame Sprache: ${sharedLanguages.map((code) => getLabel(LANGUAGE_LABELS, code)).join(', ')}`
            : undefined,
    })
  } else factors.push(unknownFactor('language', DIMENSION_WEIGHTS.social.language))

  // Privacy needs compatibility
  factors.push(
    scaleFactor(
      'privacy_needs',
      DIMENSION_WEIGHTS.social.privacyNeed,
      r1.privacyNeed,
      r2.privacyNeed,
      SOCIAL_SCALES.privacyNeed,
    ),
  )

  // Conflict resolution style compatibility
  const conflict = both(r1.conflictStyle, r2.conflictStyle)
  if (conflict) {
    const conflictScore = calculateConflictStyleCompatibility(conflict[0], conflict[1])
    factors.push({
      name: 'conflict_style',
      score: conflictScore,
      weight: DIMENSION_WEIGHTS.social.conflictStyle,
      note: conflictScore < 60 ? 'Unvereinbare Konfliktlösungsstile' : undefined,
    })
  } else factors.push(unknownFactor('conflict_style', DIMENSION_WEIGHTS.social.conflictStyle))

  return { score: weightedAverage(factors), factors }
}

/**
 * Practical compatibility: smoking, diet, shared spaces
 */
function calculatePracticalCompatibility(
  r1: ResidentProfile,
  r2: ResidentProfile,
): DimensionResult {
  const factors: FactorResult[] = []

  // Smoking compatibility
  const smoking = both(r1.smokingStatus, r2.smokingStatus)
  if (smoking) {
    const smokingScore = calculateSmokingCompatibility(smoking[0], smoking[1])
    factors.push({
      name: 'smoking',
      score: smokingScore,
      weight: DIMENSION_WEIGHTS.practical.smoking,
      note: smokingScore < 50 ? 'Raucher/Nichtraucher Konflikt möglich' : undefined,
    })
  } else factors.push(unknownFactor('smoking', DIMENSION_WEIGHTS.practical.smoking))

  // Shared space preferences
  const sharedSpaceScore = calculateSharedSpaceCompatibility(r1, r2)
  factors.push(
    sharedSpaceScore === null
      ? unknownFactor('shared_spaces', DIMENSION_WEIGHTS.practical.sharedSpaces)
      : {
          name: 'shared_spaces',
          score: sharedSpaceScore,
          weight: DIMENSION_WEIGHTS.practical.sharedSpaces,
        },
  )

  // Pet tolerance
  const pets = both(r1.petTolerance, r2.petTolerance)
  factors.push(
    pets
      ? {
          name: 'pets',
          score: pets[0] === pets[1] ? 100 : 60,
          weight: DIMENSION_WEIGHTS.practical.pets,
        }
      : unknownFactor('pets', DIMENSION_WEIGHTS.practical.pets),
  )

  // Chores contribution compatibility (similar levels = less conflict)
  factors.push(
    scaleFactor(
      'chores',
      DIMENSION_WEIGHTS.practical.chores,
      r1.choresContribution,
      r2.choresContribution,
      PRACTICAL_SCALES.choresContribution,
      (diff) => (diff >= 2 ? 'Unterschiedliche Beiträge zu Haushaltsaufgaben' : undefined),
    ),
  )

  return { score: weightedAverage(factors), factors }
}

/** |a − b| when both are known, else null. */
function gap(a: Maybe<number>, b: Maybe<number>): number | null {
  const pair = both(a, b)
  return pair ? Math.abs(pair[0] - pair[1]) : null
}

/** Exactly one side is `x` and the other `y` (both known by construction). */
function oneEach<T>(a: Maybe<T>, b: Maybe<T>, x: T, y: T): boolean {
  return (a === x && b === y) || (a === y && b === x)
}

/**
 * Risk factors: things that could cause conflict. Only KNOWN facts raise a
 * risk: an unknown smoking status is not a smoker.
 */
function calculateRiskFactors(
  r1: ResidentProfile,
  r2: ResidentProfile,
): DimensionResult & { score: number } {
  const factors: FactorResult[] = []
  let totalRisk = 0

  // Age gap risk (very different ages can create friction)
  const ages = both(r1.ageRange, r2.ageRange)
  const ageGapRisk = ages ? calculateAgeGapRisk(ages[0], ages[1]) : 0
  if (ageGapRisk > 0) {
    factors.push({ name: 'age_gap', score: ageGapRisk, weight: 1 })
    totalRisk += ageGapRisk * 0.15
  }

  // No shared language is a significant risk
  const langs = both(knownLanguages(r1.languages), knownLanguages(r2.languages))
  if (langs && !langs[0].some((l) => langs[1].includes(l))) {
    factors.push({ name: 'communication_barrier', score: 40, weight: 1 })
    totalRisk += 40 * 0.25
  }

  // Smoking mismatch risk
  if (oneEach(r1.smokingStatus, r2.smokingStatus, 'INDOOR_SMOKER', 'NON_SMOKER')) {
    factors.push({ name: 'smoking_conflict', score: 50, weight: 1 })
    totalRisk += 50 * 0.2
  }

  // Sleep schedule conflict risk
  if (oneEach(r1.sleepSchedule, r2.sleepSchedule, 'EARLY_BIRD', 'NIGHT_OWL')) {
    factors.push({ name: 'sleep_conflict', score: 35, weight: 1 })
    totalRisk += 35 * 0.2
  }

  // Extreme cleanliness difference
  if ((gap(r1.cleanlinessPractice, r2.cleanlinessPractice) ?? 0) >= 3) {
    factors.push({ name: 'cleanliness_conflict', score: 30, weight: 1 })
    totalRisk += 30 * 0.2
  }

  // Room sharing incompatibility (hard requirement)
  if (r1.roomSharingStatus === 'NEEDS_PRIVATE' || r2.roomSharingStatus === 'NEEDS_PRIVATE') {
    factors.push({ name: 'room_sharing_required', score: 80, weight: 1 })
    totalRisk += 80 * 0.3 // High weight - this is a hard requirement
  }

  // Night disturbances risk (affects roommates)
  if (r1.hasNightDisturbances === true || r2.hasNightDisturbances === true) {
    // Risk is higher if one has disturbances and other needs quiet
    const disturbanceRisk =
      (r1.hasNightDisturbances === true && r2.needsQuietEnvironment === true) ||
      (r2.hasNightDisturbances === true && r1.needsQuietEnvironment === true)
        ? 60
        : 25
    factors.push({ name: 'night_disturbance', score: disturbanceRisk, weight: 1 })
    totalRisk += disturbanceRisk * 0.15
  }

  // Sleep equipment noise risk
  const lowNoise = (n: Maybe<number>) => n !== null && n !== undefined && n <= 2
  const highNoise = (n: Maybe<number>) => n !== null && n !== undefined && n >= 4
  if (
    (r1.hasSleepEquipment === true || r2.hasSleepEquipment === true) &&
    (lowNoise(r1.noiseTolerance) || lowNoise(r2.noiseTolerance))
  ) {
    factors.push({ name: 'equipment_noise', score: 30, weight: 1 })
    totalRisk += 30 * 0.1
  }

  // Quiet environment needs conflict with noisy roommate
  if (
    (r1.needsQuietEnvironment === true && highNoise(r2.noiseTolerance)) ||
    (r2.needsQuietEnvironment === true && highNoise(r1.noiseTolerance))
  ) {
    factors.push({ name: 'quiet_vs_noisy', score: 40, weight: 1 })
    totalRisk += 40 * 0.15
  }

  // Chores contribution gap risk (potential for resentment)
  if ((gap(r1.choresContribution, r2.choresContribution) ?? 0) >= 3) {
    factors.push({ name: 'chores_imbalance', score: 35, weight: 1 })
    totalRisk += 35 * 0.15
  }

  // Recycling knowledge gap (can cause friction)
  const recyclingOrder = ['NONE', 'BASIC', 'GOOD']
  const recycling = both(r1.recyclingKnowledge, r2.recyclingKnowledge)
  if (
    recycling &&
    Math.abs(recyclingOrder.indexOf(recycling[0]) - recyclingOrder.indexOf(recycling[1])) >= 2
  ) {
    factors.push({ name: 'recycling_gap', score: 25, weight: 1 })
    totalRisk += 25 * 0.1
  }

  // Guest tolerance mismatch risk
  if ((gap(r1.guestTolerance, r2.guestTolerance) ?? 0) >= 3) {
    factors.push({ name: 'guest_conflict', score: 30, weight: 1 })
    totalRisk += 30 * 0.15
  }

  // Conflict style mismatch risk (avoidant + direct = worst combo)
  if (oneEach(r1.conflictStyle, r2.conflictStyle, 'AVOIDANT', 'DIRECT')) {
    factors.push({ name: 'conflict_style_mismatch', score: 25, weight: 1 })
    totalRisk += 25 * 0.1
  }

  return {
    score: Math.min(100, Math.round(totalRisk)),
    factors,
  }
}

// ============================================================================
// Helper functions
// ============================================================================

function calculateSleepCompatibility(s1: string, s2: string): number {
  if (s1 === s2) return 100
  if (s1 === 'IRREGULAR' || s2 === 'IRREGULAR') return 70
  if ((s1 === 'EARLY_BIRD' && s2 === 'NIGHT_OWL') || (s1 === 'NIGHT_OWL' && s2 === 'EARLY_BIRD')) {
    return 30
  }
  return 70 // Adjacent schedules
}

function calculateSocialStyleCompatibility(s1: string, s2: string): number {
  if (s1 === s2) return 100
  if (s1 === 'MODERATE' || s2 === 'MODERATE') return 80
  // Introverted + Extroverted can work but needs care
  return 60
}

/**
 * Conflict style compatibility
 * Based on IJIP Big Five research: agreeableness → constructive tactics
 */
function calculateConflictStyleCompatibility(s1: ConflictStyle, s2: ConflictStyle): number {
  if (s1 === s2) return 100
  // Cooperative bridges all styles (high agreeableness)
  if (s1 === 'COOPERATIVE' || s2 === 'COOPERATIVE') return 85
  // Avoidant + Direct is worst mismatch — one avoids, other confronts
  return 50
}

function calculateSmokingCompatibility(s1: string, s2: string): number {
  if (s1 === s2) return 100
  if (s1 === 'NON_SMOKER' && s2 === 'OUTDOOR_SMOKER') return 80
  if (s2 === 'NON_SMOKER' && s1 === 'OUTDOOR_SMOKER') return 80
  if (s1 === 'INDOOR_SMOKER' || s2 === 'INDOOR_SMOKER') {
    if (s1 === 'NON_SMOKER' || s2 === 'NON_SMOKER') return 20
    return 60
  }
  return 70
}

function calculateSharedSpaceCompatibility(
  r1: ResidentProfile,
  r2: ResidentProfile,
): number | null {
  const bath = both(r1.sharedBathroom, r2.sharedBathroom)
  const kitchen = both(r1.sharedKitchen, r2.sharedKitchen)
  if (!bath && !kitchen) return null
  let score = 100

  // Both need to accept shared spaces (only where both answers are known)
  if (bath && bath[0] !== bath[1]) score -= 20
  if (kitchen && kitchen[0] !== kitchen[1]) score -= 15

  return Math.max(0, score)
}

function calculateAgeGapRisk(a1: string, a2: string): number {
  const ageOrder = ['YOUNG_ADULT', 'ADULT', 'MIDDLE_AGED', 'SENIOR']
  const idx1 = ageOrder.indexOf(a1)
  const idx2 = ageOrder.indexOf(a2)
  const gap = Math.abs(idx1 - idx2)

  if (gap === 0) return 0
  if (gap === 1) return 10
  if (gap === 2) return 25
  return 40 // Maximum gap (young adult + senior)
}

// Language codes/names that indicate German
const GERMAN_VARIANTS = ['de', 'german', 'deutsch']
// Language codes/names that indicate English
const ENGLISH_VARIANTS = ['en', 'english']
// Language codes/names that indicate French/Italian
const FRENCH_VARIANTS = ['fr', 'french']
const ITALIAN_VARIANTS = ['it', 'italian']

function isGermanOrEnglish(lang: string): boolean {
  const l = lang.toLowerCase()
  return GERMAN_VARIANTS.includes(l) || ENGLISH_VARIANTS.includes(l)
}

function isGerman(lang: string): boolean {
  return GERMAN_VARIANTS.includes(lang.toLowerCase())
}

function isEnglish(lang: string): boolean {
  return ENGLISH_VARIANTS.includes(lang.toLowerCase())
}

function isFrenchOrItalian(lang: string): boolean {
  const l = lang.toLowerCase()
  return FRENCH_VARIANTS.includes(l) || ITALIAN_VARIANTS.includes(l)
}

/**
 * Enhanced language compatibility scoring
 * Considers: native language match, lingua franca (German/English), multiple shared languages
 * Handles both config codes (DE, EN) and legacy labels (German, English)
 */
function calculateLanguageScore(
  langs1: string[],
  langs2: string[],
  sharedLanguages: string[],
): number {
  // Perfect match - share native or multiple languages
  if (sharedLanguages.length >= 2) return 100
  if (sharedLanguages.length === 1) {
    const shared = sharedLanguages[0]
    // Native language match or strong lingua franca
    if (isGerman(shared)) return 100
    if (isEnglish(shared)) return 95
    if (isFrenchOrItalian(shared)) return 90
    return 100 // Any shared native language
  }

  // No direct overlap - check for potential communication via lingua franca
  const hasGermanOrEnglish1 = langs1.some(isGermanOrEnglish)
  const hasGermanOrEnglish2 = langs2.some(isGermanOrEnglish)

  // Both speak German or English (even if different levels)
  if (hasGermanOrEnglish1 && hasGermanOrEnglish2) return 75

  // One speaks German/English, other doesn't
  if (hasGermanOrEnglish1 || hasGermanOrEnglish2) return 50

  // No common language and no lingua franca - very difficult
  return 25
}

/** Weighted average over KNOWN factors; null when none is known. */
function weightedAverage(factors: FactorResult[]): number | null {
  const known = factors.filter((f) => !f.unknown)
  const totalWeight = known.reduce((sum, f) => sum + f.weight, 0)
  if (known.length === 0 || totalWeight === 0) return null
  const weightedSum = known.reduce((sum, f) => sum + f.score * f.weight, 0)
  return Math.round(weightedSum / totalWeight)
}

/**
 * Generate human-readable insights from scores
 */
function generateInsights(
  r1: ResidentProfile,
  r2: ResidentProfile,
  dimensions: {
    lifestyle: DimensionResult
    social: DimensionResult
    practical: DimensionResult
    risk: DimensionResult & { score: number }
  },
): { strengths: string[]; concerns: string[]; recommendations: string[]; predictions: string[] } {
  const strengths: string[] = []
  const concerns: string[] = []
  const recommendations: string[] = []

  // Analyze lifestyle
  if ((dimensions.lifestyle.score ?? 0) >= 80) {
    strengths.push('Ähnlicher Lebensstil und Tagesrhythmus')
  }

  // Analyze social
  // Only when both languages are known: an unrecorded language is no barrier.
  const langs = both(knownLanguages(r1.languages), knownLanguages(r2.languages))
  if (langs) {
    const sharedLanguages = langs[0].filter((l) => langs[1].includes(l))
    if (sharedLanguages.length > 0) {
      strengths.push(
        `Gemeinsame Sprache: ${sharedLanguages.map((code) => getLabel(LANGUAGE_LABELS, code)).join(', ')}`,
      )
    } else {
      concerns.push('Keine gemeinsame Sprache - Kommunikation schwierig')
      recommendations.push('Bildmaterial für Hausregeln bereitstellen')
    }
  }

  // Analyze practical
  if (dimensions.practical.score !== null && dimensions.practical.score < 50) {
    const smokingFactor = dimensions.practical.factors.find((f) => f.name === 'smoking')
    if (smokingFactor && smokingFactor.score < 50) {
      concerns.push('Raucher/Nichtraucher Konfliktpotential')
      recommendations.push('Klare Raucherzonen definieren')
    }
  }

  // Analyze risk
  if (dimensions.risk.score > 40) {
    recommendations.push('Regelmässige Check-ins in den ersten Wochen')
  }

  // Sleep schedule
  if (oneEach(r1.sleepSchedule, r2.sleepSchedule, 'EARLY_BIRD', 'NIGHT_OWL')) {
    concerns.push('Sehr unterschiedliche Schlafzeiten')
    recommendations.push('Räume möglichst weit voneinander platzieren')
  }

  // Positive factors
  if (both(r1.socialStyle, r2.socialStyle) && r1.socialStyle === r2.socialStyle) {
    strengths.push('Ähnliche soziale Bedürfnisse')
  }

  // Conflict style insights
  if (both(r1.conflictStyle, r2.conflictStyle) && r1.conflictStyle === r2.conflictStyle) {
    strengths.push('Ähnlicher Konfliktlösungsstil')
  } else if (oneEach(r1.conflictStyle, r2.conflictStyle, 'AVOIDANT', 'DIRECT')) {
    concerns.push('Gegensätzliche Konfliktlösungsstile (vermeidend/direkt)')
    recommendations.push('Mediation bei Konflikten frühzeitig anbieten')
  }

  // Guest tolerance insights
  const guestDiff = gap(r1.guestTolerance, r2.guestTolerance) ?? 0
  if (guestDiff >= 3) {
    concerns.push('Sehr unterschiedliche Besuchertoleranz')
    recommendations.push('Klare Besucherregeln vereinbaren')
  }

  // Health/Support factors
  if (r1.roomSharingStatus === 'NEEDS_PRIVATE' || r2.roomSharingStatus === 'NEEDS_PRIVATE') {
    concerns.push('Einer/beide benötigen Einzelzimmer')
    recommendations.push('Nur in Einheit mit verfügbarem Einzelzimmer platzieren')
  }

  if (
    (r1.hasNightDisturbances === true && r2.needsQuietEnvironment === true) ||
    (r2.hasNightDisturbances === true && r1.needsQuietEnvironment === true)
  ) {
    concerns.push('Nächtliche Unruhe trifft auf Ruhebedürfnis')
    recommendations.push('Nicht im selben Zimmer platzieren')
  }

  if (r1.needsQuietEnvironment === true && r2.needsQuietEnvironment === true) {
    strengths.push('Beide bevorzugen ruhige Umgebung')
  }

  if (r1.supportLevel === 'INTENSIVE' || r2.supportLevel === 'INTENSIVE') {
    recommendations.push(`Intensive ${BRAND.careTeam} einplanen`)
  }

  // Chores insights
  const choresDiff = gap(r1.choresContribution, r2.choresContribution) ?? 0
  if (choresDiff >= 3) {
    concerns.push('Grosse Unterschiede bei Haushaltsaufgaben')
    recommendations.push('Klare Aufgabenverteilung schriftlich festhalten')
  } else if ((r1.choresContribution ?? 0) >= 4 && (r2.choresContribution ?? 0) >= 4) {
    strengths.push('Beide engagiert bei Haushaltsaufgaben')
  }

  // Recycling insights
  if (r1.recyclingKnowledge === 'NONE' || r2.recyclingKnowledge === 'NONE') {
    recommendations.push('Recycling-Schulung für Personen ohne Erfahrung einplanen')
  }
  if (oneEach(r1.recyclingKnowledge, r2.recyclingKnowledge, 'GOOD', 'NONE')) {
    concerns.push('Recycling-Kenntnisse sehr unterschiedlich')
  }

  // Add conflict predictions based on detected issues
  const predictions: string[] = []

  // Cleanliness conflict prediction
  const cleanDiff = gap(r1.cleanlinessPractice, r2.cleanlinessPractice) ?? 0
  if (cleanDiff >= 3) {
    predictions.push('Hohe Wahrscheinlichkeit Sauberkeitskonflikt in Wochen 2-4')
  } else if (cleanDiff >= 2) {
    predictions.push('Mittlere Wahrscheinlichkeit Sauberkeitskonflikt in Wochen 3-6')
  }

  // Noise conflict prediction
  const noiseDiff = gap(r1.noiseTolerance, r2.noiseTolerance) ?? 0
  if (noiseDiff >= 3) {
    predictions.push('Hohe Wahrscheinlichkeit Lärmkonflikt in Wochen 1-3')
  }

  // Sleep schedule conflict prediction
  if (oneEach(r1.sleepSchedule, r2.sleepSchedule, 'EARLY_BIRD', 'NIGHT_OWL')) {
    predictions.push('Hohe Wahrscheinlichkeit Schlafstörungs-Beschwerden in Wochen 2-4')
  }

  // Chores conflict prediction
  if (choresDiff >= 3) {
    predictions.push('Mittlere Wahrscheinlichkeit Hausarbeitskonflikt in Wochen 4-8')
  }

  // Guest conflict prediction
  if (guestDiff >= 3) {
    predictions.push('Mittlere Wahrscheinlichkeit Besucherkonflikt in Wochen 2-6')
  }

  // Add temporal recommendations
  if (predictions.length > 0) {
    recommendations.push('Check-in in Woche 3 empfohlen (kritische Phase)')
  }

  if (dimensions.risk.score > 60) {
    recommendations.push('Wöchentliche Check-ins für ersten Monat')
  }

  return { strengths, concerns, recommendations, predictions }
}

// Re-export from shared utils for backwards compatibility
export { getScoreLabel, getScoreBadgeClass as getScoreClass } from '@/lib/utils/formatting'
