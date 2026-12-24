/**
 * Apartment-level aggregate profile calculation
 *
 * Calculates aggregate profiles from current residents and evaluates
 * how well a new resident would fit with the apartment's collective personality.
 */

import { LANGUAGE_LABELS, getLabel } from '@/lib/constants'
import type {
  ResidentProfile,
  ApartmentProfile,
  ApartmentCompatibility,
  ApartmentConflict,
  SleepSchedule,
} from './types'
import {
  hasDoubleStandard,
  isHighMaintenance,
  knownCleanliness,
  scoreCleanlinessAgainstGroup,
  type CleanlinessProfile,
} from './cleanliness'
import { APARTMENT_THRESHOLDS } from '@/lib/config/apartment-thresholds'
import { FIT_SCORE_CONFIG } from '@/lib/config/thresholds'
import {
  SLEEP_SCHEDULE_LABELS,
  SMOKING_STATUS_LABELS,
  SOCIAL_STYLE_LABELS,
  getLabel,
} from '@/lib/constants/labels'

/** The comparisons a unit fit makes — the denominator of "x von y Faktoren bekannt". */
export const FIT_CHECKS = [
  'cleanliness',
  'noise',
  'chores',
  'sleep',
  'quiet',
  'language',
  'smoking',
  'social',
] as const
export type FitCheck = (typeof FIT_CHECKS)[number]

export const FIT_CHECK_LABELS: Record<FitCheck, string> = {
  cleanliness: 'Sauberkeit',
  noise: 'Lärmtoleranz',
  chores: 'Hausarbeit',
  sleep: 'Schlafrhythmus',
  quiet: 'Ruhebedürfnis',
  language: 'Sprache',
  smoking: 'Rauchen',
  social: 'Sozialstil',
}

/** "6 von 8 Faktoren bekannt" — said wherever a fit score is shown. */
export function knownFactorsLabel(fit: { knownFactors: number; totalFactors: number }): string {
  return `${fit.knownFactors} von ${fit.totalFactors} Faktoren bekannt`
}

/**
 * Calculate apartment aggregate profile from current residents
 */
export function calculateApartmentProfile(residents: ResidentProfile[]): ApartmentProfile {
  const isEmpty = residents.length === 0

  if (isEmpty) {
    return {
      unitId: '',
      currentResidentCount: 0,
      isEmpty: true,
      avgNoiseTolerance: null,
      avgCleanlinessLevel: null,
      cleanlinessProfiles: [],
      avgPrivacyNeed: null,
      avgChoresContribution: null,
      dominantSleepSchedule: null,
      sleepScheduleDistribution: {
        EARLY_BIRD: 0,
        STANDARD: 0,
        NIGHT_OWL: 0,
        IRREGULAR: 0,
      },
      dominantSocialStyle: null,
      dominantSmokingStatus: null,
      commonLanguages: [],
      percentNeedsQuiet: 0,
      percentHasNightDisturbances: 0,
    }
  }

  // Numeric averages
  // Unknown facts ("noch nicht bekannt") are left out of every aggregate:
  // an unknown is not a 3, and not a vote for any sleep schedule.
  const avgNoiseTolerance = average(residents.map((r) => r.noiseTolerance))
  const avgCleanlinessLevel = average(residents.map((r) => r.cleanlinessPractice))
  const avgPrivacyNeed = average(residents.map((r) => r.privacyNeed))
  const avgChoresContribution = average(residents.map((r) => r.choresContribution))

  // Enum distributions and dominants
  const ALL_SLEEP_SCHEDULES: readonly SleepSchedule[] = [
    'EARLY_BIRD',
    'STANDARD',
    'NIGHT_OWL',
    'IRREGULAR',
  ]
  const sleepScheduleDistribution = distribution(
    residents.map((r) => r.sleepSchedule),
    ALL_SLEEP_SCHEDULES,
  )
  const dominantSleepSchedule = findMode(residents.map((r) => r.sleepSchedule))
  const dominantSocialStyle = findMode(residents.map((r) => r.socialStyle))
  const dominantSmokingStatus = findMode(residents.map((r) => r.smokingStatus))

  // Language overlap — for a single resident, their languages ARE the common languages
  // (the new resident needs to share at least one with them to communicate)
  const languageCounts: Record<string, number> = {}
  residents.forEach((r) => {
    r.languages.forEach((lang) => {
      languageCounts[lang] = (languageCounts[lang] || 0) + 1
    })
  })
  const minCount = residents.length === 1 ? 1 : 2
  const commonLanguages = Object.entries(languageCounts)
    .filter(([_, count]) => count >= minCount)
    .map(([lang]) => lang)
    .sort((a, b) => languageCounts[b] - languageCounts[a])

  // Boolean percentages
  const needsQuietCount = residents.filter((r) => r.needsQuietEnvironment === true).length
  const nightDisturbancesCount = residents.filter((r) => r.hasNightDisturbances === true).length
  const percentNeedsQuiet = (needsQuietCount / residents.length) * 100
  const percentHasNightDisturbances = (nightDisturbancesCount / residents.length) * 100

  return {
    unitId: '',
    currentResidentCount: residents.length,
    isEmpty: false,
    avgNoiseTolerance,
    avgCleanlinessLevel,
    cleanlinessProfiles: residents
      .map(knownCleanliness)
      .filter((p): p is CleanlinessProfile => p !== null),
    avgPrivacyNeed,
    avgChoresContribution,
    dominantSleepSchedule,
    sleepScheduleDistribution,
    dominantSocialStyle,
    dominantSmokingStatus,
    commonLanguages,
    percentNeedsQuiet,
    percentHasNightDisturbances,
  }
}

/**
 * Calculate how well a new resident fits with an apartment's aggregate profile
 */
export function calculateApartmentFit(
  newResident: ResidentProfile,
  apartmentProfile: ApartmentProfile,
): ApartmentCompatibility {
  const conflicts: ApartmentConflict[] = []
  const strengths: string[] = []
  const warnings: string[] = []
  // Which of the FIT_CHECKS could be compared (both sides known) and which
  // could not — the display says "x von y Faktoren bekannt".
  const unknownChecks: string[] = []
  const comparable = (check: FitCheck, residentKnown: boolean, apartmentKnown: boolean) => {
    if (residentKnown && apartmentKnown) return true
    unknownChecks.push(FIT_CHECK_LABELS[check])
    return false
  }

  // Empty apartment is always a perfect fit
  if (apartmentProfile.isEmpty) {
    return {
      apartmentProfile,
      fitScore: 100,
      conflicts: [],
      strengths: ['Erste Person in der Wohnung - keine Konflikte möglich'],
      warnings: [],
      knownFactors: 0,
      totalFactors: 0,
      unknownFactors: [],
    }
  }

  // Cleanliness fit is directional: it matters who expects what of whom, not
  // how far apart two numbers are. Scored against each current resident
  // individually — the worst pairing is what produces the incidents, and an
  // average would hide it. See lib/compatibility/cleanliness.ts.
  const newCleanliness = knownCleanliness(newResident)
  if (
    comparable(
      'cleanliness',
      newCleanliness !== null,
      apartmentProfile.cleanlinessProfiles.length > 0,
    ) &&
    newCleanliness
  ) {
    const fit = scoreCleanlinessAgainstGroup(newCleanliness, apartmentProfile.cleanlinessProfiles)

    const severity =
      fit.score <= APARTMENT_THRESHOLDS.cleanlinessFit.BLOCKING
        ? 'BLOCKING'
        : fit.score <= APARTMENT_THRESHOLDS.cleanlinessFit.HIGH
          ? 'HIGH'
          : fit.score <= APARTMENT_THRESHOLDS.cleanlinessFit.MEDIUM
            ? 'MEDIUM'
            : null

    if (severity && fit.note) {
      conflicts.push({
        attribute: 'cleanlinessPractice',
        severity,
        message: fit.note,
        residentValue: newCleanliness.cleanlinessPractice,
        apartmentAverage: apartmentProfile.avgCleanlinessLevel ?? 0,
      })
    } else if (fit.score >= APARTMENT_THRESHOLDS.cleanlinessFit.HARMONIOUS) {
      strengths.push('Sauberkeitsansprüche passen zusammen')
    }

    // Worth naming even when the score is acceptable: someone who expects more
    // than they contribute tends to produce repeated complaints rather than one
    // clear conflict, which is hard to see from incident reports alone.
    if (hasDoubleStandard(newCleanliness)) {
      warnings.push(
        'Erwartet mehr Ordnung von anderen, als sie/er selbst hält — Putzplan im Haus früh klären',
      )
    }

    // A separate question from the one above, and it was computed and dropped:
    // this is about sensitivity, not fairness. Someone who expects a lot AND
    // tolerates little is the hardest person to place well, whatever they
    // contribute themselves — and the product has the remedy its own docstring
    // names, so the warning points at it.
    if (isHighMaintenance(newCleanliness)) {
      warnings.push(
        'Hohe Ansprüche bei geringer Toleranz — braucht eine Unterkunft mit klar geregeltem Putzplan',
      )
    }
  }

  // Check noise tolerance compatibility
  const noise = newResident.noiseTolerance
  if (
    comparable('noise', noise !== null, apartmentProfile.avgNoiseTolerance !== null) &&
    noise !== null &&
    apartmentProfile.avgNoiseTolerance !== null
  ) {
    const diff = Math.abs(noise - apartmentProfile.avgNoiseTolerance)

    if (diff >= APARTMENT_THRESHOLDS.noiseTolerance.HIGH) {
      conflicts.push({
        attribute: 'noiseTolerance',
        severity: 'HIGH',
        message: `Grosse Lärmtoleranz-Differenz: Person ${noise}/5, Wohnung Ø ${apartmentProfile.avgNoiseTolerance.toFixed(1)}/5`,
        residentValue: noise,
        apartmentAverage: apartmentProfile.avgNoiseTolerance,
      })
    } else if (diff >= APARTMENT_THRESHOLDS.noiseTolerance.MEDIUM) {
      conflicts.push({
        attribute: 'noiseTolerance',
        severity: 'MEDIUM',
        message: `Moderate Lärmtoleranz-Differenz: Person ${noise}/5, Wohnung Ø ${apartmentProfile.avgNoiseTolerance.toFixed(1)}/5`,
        residentValue: noise,
        apartmentAverage: apartmentProfile.avgNoiseTolerance,
      })
    } else if (diff <= 0.5) {
      strengths.push(`Ähnliche Lärmtoleranz (${noise}/5)`)
    }
  }

  // Check chores contribution compatibility
  const chores = newResident.choresContribution
  if (
    comparable('chores', chores !== null, apartmentProfile.avgChoresContribution !== null) &&
    chores !== null &&
    apartmentProfile.avgChoresContribution !== null
  ) {
    const diff = Math.abs(chores - apartmentProfile.avgChoresContribution)

    if (diff >= APARTMENT_THRESHOLDS.choresContribution.MEDIUM) {
      conflicts.push({
        attribute: 'choresContribution',
        severity: 'MEDIUM',
        message: `Unterschiedliche Hausarbeit-Beteiligung: Person ${chores}/5, Wohnung Ø ${apartmentProfile.avgChoresContribution.toFixed(1)}/5`,
        residentValue: chores,
        apartmentAverage: apartmentProfile.avgChoresContribution,
      })
    } else if (diff >= APARTMENT_THRESHOLDS.choresContribution.LOW) {
      conflicts.push({
        attribute: 'choresContribution',
        severity: 'LOW',
        message: `Leichte Hausarbeit-Differenz: Person ${chores}/5, Wohnung Ø ${apartmentProfile.avgChoresContribution.toFixed(1)}/5`,
        residentValue: chores,
        apartmentAverage: apartmentProfile.avgChoresContribution,
      })
    }
  }

  // Check sleep schedule compatibility
  if (
    comparable(
      'sleep',
      newResident.sleepSchedule !== null,
      apartmentProfile.dominantSleepSchedule !== null,
    ) &&
    apartmentProfile.dominantSleepSchedule
  ) {
    const isConflicting =
      (newResident.sleepSchedule === 'EARLY_BIRD' &&
        apartmentProfile.dominantSleepSchedule === 'NIGHT_OWL') ||
      (newResident.sleepSchedule === 'NIGHT_OWL' &&
        apartmentProfile.dominantSleepSchedule === 'EARLY_BIRD')

    if (isConflicting) {
      const dominantPercent =
        apartmentProfile.sleepScheduleDistribution[apartmentProfile.dominantSleepSchedule]
      const residentSleepLabel = getLabel(SLEEP_SCHEDULE_LABELS, newResident.sleepSchedule)
      const apartmentSleepLabel = getLabel(
        SLEEP_SCHEDULE_LABELS,
        apartmentProfile.dominantSleepSchedule,
      )
      if (dominantPercent >= 70) {
        conflicts.push({
          attribute: 'sleepSchedule',
          severity: 'HIGH',
          message: `Schlafrhythmus-Konflikt: ${residentSleepLabel} vs. ${dominantPercent.toFixed(0)}% ${apartmentSleepLabel}`,
          residentValue: newResident.sleepSchedule ?? '',
          apartmentAverage: apartmentProfile.dominantSleepSchedule,
        })
      } else {
        conflicts.push({
          attribute: 'sleepSchedule',
          severity: 'MEDIUM',
          message: `Schlafrhythmus-Unterschied: ${residentSleepLabel} vs. ${apartmentSleepLabel}`,
          residentValue: newResident.sleepSchedule ?? '',
          apartmentAverage: apartmentProfile.dominantSleepSchedule,
        })
      }
    } else if (newResident.sleepSchedule === apartmentProfile.dominantSleepSchedule) {
      strengths.push(
        `Passender Schlafrhythmus (${getLabel(SLEEP_SCHEDULE_LABELS, newResident.sleepSchedule)})`,
      )
    }
  }

  // Check quiet environment needs vs night disturbances
  comparable('quiet', newResident.needsQuietEnvironment !== null, true)
  if (
    newResident.needsQuietEnvironment === true &&
    apartmentProfile.percentHasNightDisturbances >= APARTMENT_THRESHOLDS.nightDisturbances.HIGH
  ) {
    conflicts.push({
      attribute: 'quietEnvironment',
      severity: 'HIGH',
      message: `Ruhe-Bedürfnis vs. ${apartmentProfile.percentHasNightDisturbances.toFixed(0)}% mit nächtlichen Störungen`,
      residentValue: 'Braucht Ruhe',
      apartmentAverage: `${apartmentProfile.percentHasNightDisturbances.toFixed(0)}% Störungen`,
    })
  } else if (
    newResident.needsQuietEnvironment === true &&
    apartmentProfile.percentHasNightDisturbances < 20
  ) {
    strengths.push('Ruhige Umgebung vorhanden')
  }

  // Check language overlap
  if (
    comparable(
      'language',
      newResident.languages.length > 0,
      apartmentProfile.commonLanguages.length > 0,
    )
  ) {
    const sharedLanguages = newResident.languages.filter((lang) =>
      apartmentProfile.commonLanguages.includes(lang),
    )
    if (sharedLanguages.length > 0) {
      strengths.push(
        `Gemeinsame Sprache: ${sharedLanguages.map((code) => getLabel(LANGUAGE_LABELS, code)).join(', ')}`,
      )
    } else {
      warnings.push('Keine gemeinsame Sprache mit Mehrheit')
    }
  }

  // Check smoking compatibility
  if (
    comparable(
      'smoking',
      newResident.smokingStatus !== null,
      apartmentProfile.dominantSmokingStatus !== null,
    ) &&
    apartmentProfile.dominantSmokingStatus
  ) {
    if (
      newResident.smokingStatus === 'NON_SMOKER' &&
      apartmentProfile.dominantSmokingStatus !== 'NON_SMOKER'
    ) {
      conflicts.push({
        attribute: 'smokingStatus',
        severity: 'MEDIUM',
        message: `Nichtraucher in Wohnung mit ${getLabel(SMOKING_STATUS_LABELS, apartmentProfile.dominantSmokingStatus)}`,
        residentValue: newResident.smokingStatus ?? '',
        apartmentAverage: apartmentProfile.dominantSmokingStatus,
      })
    } else if (newResident.smokingStatus === apartmentProfile.dominantSmokingStatus) {
      strengths.push(
        `Übereinstimmender Rauchstatus (${getLabel(SMOKING_STATUS_LABELS, newResident.smokingStatus)})`,
      )
    }
  }

  // Check social style compatibility
  if (
    comparable(
      'social',
      newResident.socialStyle !== null,
      apartmentProfile.dominantSocialStyle !== null,
    ) &&
    apartmentProfile.dominantSocialStyle
  ) {
    if (newResident.socialStyle === apartmentProfile.dominantSocialStyle) {
      strengths.push(
        `Ähnlicher Sozialstil (${getLabel(SOCIAL_STYLE_LABELS, newResident.socialStyle)})`,
      )
    } else if (
      (newResident.socialStyle === 'INTROVERTED' &&
        apartmentProfile.dominantSocialStyle === 'EXTROVERTED') ||
      (newResident.socialStyle === 'EXTROVERTED' &&
        apartmentProfile.dominantSocialStyle === 'INTROVERTED')
    ) {
      conflicts.push({
        attribute: 'socialStyle',
        severity: 'LOW',
        message: `Unterschiedlicher Sozialstil: ${getLabel(SOCIAL_STYLE_LABELS, newResident.socialStyle)} vs. ${getLabel(SOCIAL_STYLE_LABELS, apartmentProfile.dominantSocialStyle)}`,
        residentValue: newResident.socialStyle ?? '',
        apartmentAverage: apartmentProfile.dominantSocialStyle,
      })
    }
  }

  // Calculate fit score
  const fitScore = calculateFitScore(conflicts, strengths, apartmentProfile.currentResidentCount)

  return {
    apartmentProfile,
    fitScore,
    conflicts,
    strengths,
    warnings,
    knownFactors: FIT_CHECKS.length - unknownChecks.length,
    totalFactors: FIT_CHECKS.length,
    unknownFactors: unknownChecks,
  }
}

/**
 * Calculate fit score from 0-100 based on conflicts and strengths
 * Uses FIT_SCORE_CONFIG from thresholds.ts (SSOT)
 */
function calculateFitScore(
  conflicts: ApartmentConflict[],
  strengths: string[],
  residentCount: number,
): number {
  const { penalties, bonuses } = FIT_SCORE_CONFIG
  let score = 100

  // Deduct points for conflicts using config values
  conflicts.forEach((conflict) => {
    score -= penalties[conflict.severity] ?? 0
  })

  // Add bonus for strengths (capped)
  const strengthBonus = Math.min(strengths.length * bonuses.perStrength, bonuses.maxStrengthBonus)
  score += strengthBonus

  // Slight bonus for joining a smaller group (easier integration)
  if (residentCount <= bonuses.smallGroupThreshold) {
    score += bonuses.smallGroup
  }

  // Clamp to 0-100
  return Math.max(0, Math.min(100, score))
}

/**
 * Calculate average of numbers
 */
function average(values: Array<number | null>): number | null {
  const numbers = values.filter((n): n is number => n !== null)
  if (numbers.length === 0) return null
  const sum = numbers.reduce((acc, n) => acc + n, 0)
  return sum / numbers.length
}

/**
 * Find the most common value (mode) in an array
 */
function findMode<T extends string>(all: Array<T | null>): T | null {
  const values = all.filter((v): v is T => v !== null)
  if (values.length === 0) return null

  const counts: Record<string, number> = {}
  values.forEach((v) => {
    counts[v] = (counts[v] || 0) + 1
  })

  let maxCount = 0
  let mode: T | null = null

  Object.entries(counts).forEach(([value, count]) => {
    if (count > maxCount) {
      maxCount = count
      mode = value as T
    }
  })

  return mode
}

/**
 * Calculate percentage distribution of enum values.
 * Initializes all known keys to 0 so consumers can rely on all keys being present.
 */
function distribution<T extends string>(
  all: Array<T | null>,
  allKeys?: readonly T[],
): Record<T, number> {
  const values = all.filter((v): v is T => v !== null)
  // Initialize all keys to 0 if provided
  const percentages: Record<string, number> = {}
  if (allKeys) {
    for (const key of allKeys) {
      percentages[key] = 0
    }
  }

  if (values.length === 0) return percentages as Record<T, number>

  const counts: Record<string, number> = {}
  values.forEach((v) => {
    counts[v] = (counts[v] || 0) + 1
  })

  Object.entries(counts).forEach(([value, count]) => {
    percentages[value] = (count / values.length) * 100
  })

  return percentages as Record<T, number>
}
