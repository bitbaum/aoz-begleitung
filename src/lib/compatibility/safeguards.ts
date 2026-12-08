/**
 * Discrimination Safeguard Validation
 *
 * Explicit code-level checks to prevent the compatibility algorithm
 * from producing scores that could enable proxy discrimination.
 *
 * Validates that low scores are not driven by a single factor
 * (language, age, etc.) which could serve as proxies for
 * ethnicity, nationality, or other protected characteristics.
 */

import type { CompatibilityScore, ResidentProfile } from './types'

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface SafeguardResult {
  safe: boolean
  warnings: SafeguardWarning[]
}

export interface SafeguardWarning {
  type: 'LANGUAGE_ONLY' | 'AGE_ONLY' | 'SINGLE_DIMENSION' | 'EXTREME_GAP'
  message: string // German — shown to staff
  detail: string // English — for logging
}

// ─────────────────────────────────────────────────────────────────────────────
// Thresholds
// ─────────────────────────────────────────────────────────────────────────────

/** Score below this triggers safeguard checks */
const LOW_SCORE_THRESHOLD = 40

/** If one dimension is this much lower than others, flag it */
const DIMENSION_GAP_THRESHOLD = 40

/** Minimum number of shared languages for language-only flag */
const LANGUAGE_OVERLAP_THRESHOLD = 0

// ─────────────────────────────────────────────────────────────────────────────
// Age distance map
// ─────────────────────────────────────────────────────────────────────────────

const AGE_ORDER = ['YOUNG_ADULT', 'ADULT', 'MIDDLE_AGED', 'SENIOR'] as const

function ageDistance(a: string, b: string): number {
  const idxA = AGE_ORDER.indexOf(a as (typeof AGE_ORDER)[number])
  const idxB = AGE_ORDER.indexOf(b as (typeof AGE_ORDER)[number])
  if (idxA === -1 || idxB === -1) return 0
  return Math.abs(idxA - idxB)
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Safeguard Check
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validate a compatibility score for potential discrimination patterns.
 *
 * Should be called after `calculateCompatibility()` to flag results
 * that may need human review before acting on them.
 *
 * Returns { safe: true, warnings: [] } if no concerns,
 * or { safe: false, warnings: [...] } with specific concerns.
 */
export function validateScoreForDiscrimination(
  score: CompatibilityScore,
  resident1: ResidentProfile,
  resident2: ResidentProfile,
): SafeguardResult {
  const warnings: SafeguardWarning[] = []

  // Only check low scores — high scores don't pose discrimination risk. No
  // score (nothing known) is no verdict at all, so nothing to check.
  if (score.overall === null || score.overall >= LOW_SCORE_THRESHOLD) {
    return { safe: true, warnings: [] }
  }
  // An unknown dimension neither helps nor hurts these comparisons.
  const lifestyle = score.lifestyle ?? 100
  const social = score.social ?? 100
  const practical = score.practical ?? 100

  // ── Check 1: Language-only low score ───────────────────────────────
  // If social dimension is the only low one and residents share no languages,
  // the low score may be driven entirely by language barrier.
  const sharedLanguages = resident1.languages.filter((l) => resident2.languages.includes(l))

  if (
    sharedLanguages.length <= LANGUAGE_OVERLAP_THRESHOLD &&
    score.social !== null &&
    social < 40 &&
    lifestyle >= 60 &&
    practical >= 60
  ) {
    warnings.push({
      type: 'LANGUAGE_ONLY',
      message:
        'Tiefe Bewertung basiert hauptsächlich auf fehlender gemeinsamer Sprache. Andere Faktoren zeigen gute Kompatibilität.',
      detail: `Low score (${score.overall}) driven by language barrier only. Lifestyle=${score.lifestyle}, Practical=${score.practical}, Social=${score.social}. Shared languages: ${sharedLanguages.length}`,
    })
  }

  // ── Check 2: Age-only low score ────────────────────────────────────
  // Large age gap shouldn't be the sole reason for a low score.
  const ageDist =
    resident1.ageRange && resident2.ageRange
      ? ageDistance(resident1.ageRange, resident2.ageRange)
      : 0
  if (ageDist >= 2 && score.risk > 50 && lifestyle >= 50 && practical >= 50 && social >= 50) {
    warnings.push({
      type: 'AGE_ONLY',
      message:
        'Tiefe Bewertung basiert hauptsächlich auf Altersunterschied. Prüfen Sie, ob andere Kompatibilitätsfaktoren berücksichtigt wurden.',
      detail: `Low score (${score.overall}) may be driven by age gap (${resident1.ageRange} vs ${resident2.ageRange}, distance=${ageDist}). Other dimensions are acceptable.`,
    })
  }

  // ── Check 3: Single dimension pulling score down ───────────────────
  // If one dimension is dramatically lower than the rest, flag it.
  const dimensions = [
    { name: 'Lebensstil', score: score.lifestyle },
    { name: 'Sozial', score: score.social },
    { name: 'Praktisch', score: score.practical },
  ].filter((d): d is { name: string; score: number } => d.score !== null)

  for (const dim of dimensions) {
    const othersAvg =
      dimensions.filter((d) => d.name !== dim.name).reduce((s, d) => s + d.score, 0) /
      (dimensions.length - 1)

    if (
      dimensions.length > 1 &&
      dim.score < othersAvg - DIMENSION_GAP_THRESHOLD &&
      dim.score < 30
    ) {
      warnings.push({
        type: 'SINGLE_DIMENSION',
        message: `Dimension "${dim.name}" ist deutlich niedriger als andere (${dim.score} vs. Ø${Math.round(othersAvg)}). Prüfen Sie die Einzelfaktoren.`,
        detail: `Single dimension ${dim.name}=${dim.score} is ${Math.round(othersAvg - dim.score)} points below others avg (${Math.round(othersAvg)}). Overall=${score.overall}`,
      })
    }
  }

  // ── Check 4: Very low score needs human review ─────────────────────
  if (score.overall < 20 && warnings.length === 0) {
    warnings.push({
      type: 'EXTREME_GAP',
      message:
        'Sehr tiefe Kompatibilitätsbewertung. Bitte prüfen Sie die Einzelfaktoren vor einer Entscheidung.',
      detail: `Extremely low score (${score.overall}) without specific pattern. Manual review recommended.`,
    })
  }

  return {
    safe: warnings.length === 0,
    warnings,
  }
}
