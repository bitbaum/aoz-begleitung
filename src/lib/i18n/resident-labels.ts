/**
 * Translated names for the resident-facing enums the portal shows.
 *
 * Each of these used to come from a German label map — `SOCIAL_STYLE_LABELS`,
 * `MAINTENANCE_CATEGORY_LABELS`, `TRANSFER_REQUEST_STATUS_LABELS`,
 * `COMPATIBILITY_SCORE_LABELS`, `EXPENSE_CATEGORIES[].label` and the
 * `optionLabels` / `lowLabel` / `highLabel` of `RESIDENT_FACTORS`. Those maps
 * stay: staff read them, in German, by design. The resident reads these.
 *
 * Keyed by the same ids the config declares, so the two cannot drift: a new
 * option with no key is a type error here, and an unknown stored value shows
 * its raw id rather than borrowing German.
 *
 * @see src/lib/i18n/activity-labels.ts — same rule, same shape.
 */

import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'
import { LOCALES, type LocaleId } from './locales'
import type { ScoreLevel } from '@/lib/config/thresholds'
import type { ExpenseCategoryId } from '@/lib/config/expenses'

function lookup(t: Translator, keys: Record<string, MessageKey>, id: string): string {
  const key = keys[id]
  return key ? t(key) : id
}

// ---------------------------------------------------------------------------
// Dashboard cards
// ---------------------------------------------------------------------------

const SOCIAL_STYLE_KEYS: Record<string, MessageKey> = {
  INTROVERTED: 'resident.socialStyle.INTROVERTED',
  MODERATE: 'resident.socialStyle.MODERATE',
  EXTROVERTED: 'resident.socialStyle.EXTROVERTED',
}

const SCORE_LEVEL_KEYS: Record<ScoreLevel, MessageKey> = {
  excellent: 'resident.score.excellent',
  good: 'resident.score.good',
  moderate: 'resident.score.moderate',
  low: 'resident.score.low',
  critical: 'resident.score.critical',
}

const MAINTENANCE_CATEGORY_KEYS: Record<string, MessageKey> = {
  PLUMBING: 'maintenance.category.PLUMBING',
  ELECTRICAL: 'maintenance.category.ELECTRICAL',
  HEATING_COOLING: 'maintenance.category.HEATING_COOLING',
  APPLIANCE: 'maintenance.category.APPLIANCE',
  STRUCTURAL: 'maintenance.category.STRUCTURAL',
  PEST_CONTROL: 'maintenance.category.PEST_CONTROL',
  SECURITY: 'maintenance.category.SECURITY',
  CLEANING: 'maintenance.category.CLEANING',
  EXTERIOR: 'maintenance.category.EXTERIOR',
  OTHER: 'maintenance.category.OTHER',
}

const TRANSFER_STATUS_KEYS: Record<string, MessageKey> = {
  PENDING: 'transfer.status.PENDING',
  APPROVED: 'transfer.status.APPROVED',
  DENIED: 'transfer.status.DENIED',
  COMPLETED: 'transfer.status.COMPLETED',
  CANCELLED: 'transfer.status.CANCELLED',
}

const EXPENSE_CATEGORY_KEYS: Record<ExpenseCategoryId, MessageKey> = {
  GROCERIES: 'expenses.category.GROCERIES',
  HOUSEHOLD: 'expenses.category.HOUSEHOLD',
  INTERNET: 'expenses.category.INTERNET',
  UTILITIES: 'expenses.category.UTILITIES',
  FURNITURE: 'expenses.category.FURNITURE',
  LEISURE: 'expenses.category.LEISURE',
  OTHER: 'expenses.category.OTHER',
}

export function socialStyleLabel(t: Translator, id: string): string {
  return lookup(t, SOCIAL_STYLE_KEYS, id)
}

export function scoreLevelLabel(t: Translator, level: ScoreLevel): string {
  return t(SCORE_LEVEL_KEYS[level])
}

export function maintenanceCategoryLabel(t: Translator, id: string): string {
  return lookup(t, MAINTENANCE_CATEGORY_KEYS, id)
}

export function transferStatusLabel(t: Translator, id: string): string {
  return lookup(t, TRANSFER_STATUS_KEYS, id)
}

export function expenseCategoryText(t: Translator, id: string): string {
  return lookup(t, EXPENSE_CATEGORY_KEYS, id)
}

// ---------------------------------------------------------------------------
// Preferences form — the RESIDENT_FACTORS a resident fills in themselves
// ---------------------------------------------------------------------------

/** Enum factors the preferences form offers, option id → key. */
const FACTOR_OPTION_KEYS = {
  sleepSchedule: {
    EARLY_BIRD: 'preferences.option.sleep.EARLY_BIRD',
    STANDARD: 'preferences.option.sleep.STANDARD',
    NIGHT_OWL: 'preferences.option.sleep.NIGHT_OWL',
    IRREGULAR: 'preferences.option.sleep.IRREGULAR',
  },
  socialStyle: {
    INTROVERTED: 'preferences.option.social.INTROVERTED',
    MODERATE: 'preferences.option.social.MODERATE',
    EXTROVERTED: 'preferences.option.social.EXTROVERTED',
  },
  smokingStatus: {
    NON_SMOKER: 'preferences.option.smoking.NON_SMOKER',
    OUTDOOR_SMOKER: 'preferences.option.smoking.OUTDOOR_SMOKER',
    INDOOR_SMOKER: 'preferences.option.smoking.INDOOR_SMOKER',
  },
  ageRange: {
    YOUNG_ADULT: 'preferences.option.age.YOUNG_ADULT',
    ADULT: 'preferences.option.age.ADULT',
    MIDDLE_AGED: 'preferences.option.age.MIDDLE_AGED',
    SENIOR: 'preferences.option.age.SENIOR',
  },
  dietaryNeeds: {
    SEPARATE_COOKWARE: 'preferences.option.diet.SEPARATE_COOKWARE',
    VEGETARIAN: 'preferences.option.diet.VEGETARIAN',
    VEGAN: 'preferences.option.diet.VEGAN',
    NONE: 'preferences.option.diet.NONE',
  },
} as const satisfies Record<string, Record<string, MessageKey>>

export type PreferenceEnumFactor = keyof typeof FACTOR_OPTION_KEYS

/** Scale factors: the words at either end of the 1–5 row. */
const SCALE_KEYS = {
  noiseTolerance: { low: 'preferences.scale.noise.low', high: 'preferences.scale.noise.high' },
  cleanlinessPractice: {
    low: 'preferences.scale.tidyOwn.low',
    high: 'preferences.scale.tidyOwn.high',
  },
  cleanlinessExpectation: {
    low: 'preferences.scale.tidyOthers.low',
    high: 'preferences.scale.tidyOthers.high',
  },
  chaosTolerance: { low: 'preferences.scale.mess.low', high: 'preferences.scale.mess.high' },
  privacyNeed: { low: 'preferences.scale.privacy.low', high: 'preferences.scale.privacy.high' },
} as const satisfies Record<string, { low: MessageKey; high: MessageKey }>

export type PreferenceScaleFactor = keyof typeof SCALE_KEYS

/** Option label; tolerant of the lower-case ids older self-entries stored. */
export function preferenceOptionLabel(
  t: Translator,
  factor: PreferenceEnumFactor,
  option: string,
): string {
  const keys: Record<string, MessageKey> = FACTOR_OPTION_KEYS[factor]
  return lookup(t, keys, option.toUpperCase())
}

export function preferenceScaleEnds(
  t: Translator,
  factor: PreferenceScaleFactor,
): { low: string; high: string } {
  return { low: t(SCALE_KEYS[factor].low), high: t(SCALE_KEYS[factor].high) }
}

/**
 * A language's name in the reader's language — «Arabisch», «Arabic», «العربية».
 *
 * Intl already knows every language name in every language, so these are not
 * dictionary strings. `OTHER` is the one option that is not a language.
 */
export function languageOptionLabel(t: Translator, locale: LocaleId, code: string): string {
  if (code.toUpperCase() === 'OTHER') return t('preferences.option.language.OTHER')
  try {
    const display = new Intl.DisplayNames([LOCALES[locale].intlTag], { type: 'language' })
    return display.of(code.toLowerCase()) ?? code
  } catch {
    return code
  }
}
