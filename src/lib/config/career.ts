/**
 * The career profile — SSOT for its vocabulary, limits and validation.
 *
 * ## What it is for
 *
 * A job coach proposing a kitchen to someone who ran an IT office was the
 * mismatch the product could not see: the person's own goals, languages and
 * history lived in their head and in a PDF nobody could find. This profile is
 * where the client writes those down, once, in their own words — and the CV
 * an employer reads is generated from it, so the two never disagree.
 *
 * ## Rules held here (tests enforce them)
 *
 * - **The client owns it.** Every field is optional; staff never write it.
 *   Nothing here is a verdict about a person: there is no score, no rating,
 *   no "employability". The support level is a REQUEST for help, chosen by
 *   the client, and its copy says so.
 * - **Consent is a field, not a policy somewhere else.** `shareWithCoaches`
 *   decides whether staff see the profile and the client's own CV files.
 *   The support level is the one exception: it is the client's instruction
 *   to their coaches about how to help, and hiding it would make it useless.
 *   The portal says this out loud next to the switch.
 * - **Minimum data.** No nationality, no date of birth, no permit, no
 *   religion, no photo by default. Contact details on a CV are typed by the
 *   client for the CV, never copied from anywhere.
 * - **Nothing invented.** Empty sections are omitted from the CV; the AI
 *   helper proposes, the client confirms, nothing is saved without a tap.
 *
 * @see docs/PRODUCT-STRATEGY.md §3.1, §3.13, B6, B8
 */

import { z } from 'zod'
import { CEFR_LEVELS } from './learning'
import { TASK_MIX_TASKS, type TaskMixTaskId } from './task-mix'

/* ------------------------------------------------------------------ *
 * Support level
 * ------------------------------------------------------------------ */

/**
 * How much help a client wants with the search. NOT a ranking: the client
 * picks it, and it says what help they want, not what they are worth.
 *
 * Order matters: it is the order the coach's desk sorts by — the most help
 * asked for first, so coaching time goes where it is asked for.
 */
export const CAREER_SUPPORT_LEVELS = ['WITH_A_COACH', 'WITH_A_CHECK', 'ON_MY_OWN'] as const
export type CareerSupportLevelId = (typeof CAREER_SUPPORT_LEVELS)[number]

/** No profile, or no choice made: today's model, where the coach proposes places. */
export const DEFAULT_CAREER_SUPPORT_LEVEL: CareerSupportLevelId = 'WITH_A_COACH'

export function isCareerSupportLevel(value: unknown): value is CareerSupportLevelId {
  return typeof value === 'string' && (CAREER_SUPPORT_LEVELS as readonly string[]).includes(value)
}

/** Lower = more help asked for = earlier on the coach's desk. */
export function supportLevelRank(level: CareerSupportLevelId): number {
  return CAREER_SUPPORT_LEVELS.indexOf(level)
}

/* ------------------------------------------------------------------ *
 * Vocabulary
 * ------------------------------------------------------------------ */

/** CEFR, plus first language — a CV names it, and CEFR has no level for it. */
export const CAREER_LANGUAGE_LEVELS = ['NATIVE', ...CEFR_LEVELS] as const
export type CareerLanguageLevelId = (typeof CAREER_LANGUAGE_LEVELS)[number]

/**
 * Languages offered in the picker, as ISO 639 codes. Names are rendered by
 * `Intl.DisplayNames` in the reader's (or the CV's) language, so this list
 * carries no words. The languages people in this programme most often speak
 * first, then the Swiss national languages and the common working languages.
 */
export const CAREER_LANGUAGE_CODES = [
  'de',
  'fr',
  'it',
  'en',
  'ar',
  'fa',
  'prs',
  'ps',
  'ti',
  'am',
  'so',
  'ku',
  'tr',
  'uk',
  'ru',
  'sq',
  'es',
  'pt',
  'ur',
  'ta',
  'bn',
  'zh',
  'sw',
  'om',
] as const

const LANGUAGE_CODE = /^[a-z]{2,3}$/

/** Swiss licence categories — identifiers, shown as they are on the licence itself. */
export const DRIVING_LICENCE_CATEGORIES = [
  'A1',
  'A',
  'B',
  'BE',
  'C1',
  'C',
  'CE',
  'D1',
  'D',
] as const
export type DrivingLicenceCategoryId = (typeof DRIVING_LICENCE_CATEGORIES)[number]

/**
 * Job-goal suggestions are the listing task vocabulary, on purpose: a goal
 * written in the same words a listing's task mix uses can be compared with it
 * as a FACT ("the listing says mostly kitchen; the person said office"), which
 * is what lets the job-coach queue name a mismatch without guessing.
 */
export const CAREER_GOAL_TASKS: readonly TaskMixTaskId[] = TASK_MIX_TASKS

/** Is a stated education recognised in Switzerland? `null` = not said. */
export const RECOGNITION_STATES = ['YES', 'IN_PROGRESS', 'NO'] as const
export type RecognitionStateId = (typeof RECOGNITION_STATES)[number]

/** The languages a CV can be generated in. German first: it is the default. */
export const CV_LANGUAGES = ['de', 'en', 'fr'] as const
export type CvLanguageId = (typeof CV_LANGUAGES)[number]

export function isCvLanguage(value: unknown): value is CvLanguageId {
  return typeof value === 'string' && (CV_LANGUAGES as readonly string[]).includes(value)
}

export const CV_FORMATS = ['pdf', 'docx'] as const
export type CvFormatId = (typeof CV_FORMATS)[number]

export function isCvFormat(value: unknown): value is CvFormatId {
  return typeof value === 'string' && (CV_FORMATS as readonly string[]).includes(value)
}

/**
 * Names of file formats — identifiers, the same in every language, which is
 * why they are not dictionary keys (Cyrillic dictionaries may not contain
 * Latin letters, and "PDF" is not translated anywhere).
 */
export const CV_FORMAT_NAMES: Record<CvFormatId, string> = { pdf: 'PDF', docx: 'Word' }

/** Endonyms for the CV language picker — a language is named in itself. */
export const CV_LANGUAGE_ENDONYMS: Record<CvLanguageId, string> = {
  de: 'Deutsch',
  en: 'English',
  fr: 'Français',
}

/* ------------------------------------------------------------------ *
 * Limits
 * ------------------------------------------------------------------ */

export const CAREER_LIMITS = {
  headline: 120,
  summary: 800,
  shortText: 120,
  description: 600,
  listItem: 80,
  maxGoalRoles: 8,
  maxSkills: 25,
  maxLanguages: 12,
  maxExperience: 15,
  maxEducation: 10,
  maxHoursPerWeek: 60,
  /** Text sent to the AI helper. A long CV is two pages; this is about six. */
  maxAssistText: 15_000,
} as const

/* ------------------------------------------------------------------ *
 * Shapes
 * ------------------------------------------------------------------ */

/**
 * A point in a CV timeline: a year, or a year and month. Never a day — a CV
 * does not need one, and a day is more than the employer needs to know.
 */
export const YEAR_MONTH = /^(19|20)\d{2}(-(0[1-9]|1[0-2]))?$/

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null)

const requiredText = (max: number) => z.string().trim().min(1).max(max)

const yearMonth = z
  .string()
  .trim()
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional()
  .transform((value) => value ?? null)
  .refine((value) => value === null || YEAR_MONTH.test(value), { message: 'YYYY or YYYY-MM' })

const textList = (maxItems: number) =>
  z
    .array(z.string().trim().max(CAREER_LIMITS.listItem))
    .max(maxItems)
    .default([])
    .transform((items) => dedupe(items.filter((item) => item.length > 0)))

function dedupe(items: string[]): string[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = item.toLocaleLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const CareerLanguageSchema = z.object({
  code: z.string().trim().toLowerCase().regex(LANGUAGE_CODE),
  level: z.enum(CAREER_LANGUAGE_LEVELS),
})
export type CareerLanguage = z.infer<typeof CareerLanguageSchema>

export const CareerExperienceSchema = z
  .object({
    role: requiredText(CAREER_LIMITS.shortText),
    organisation: optionalText(CAREER_LIMITS.shortText),
    place: optionalText(CAREER_LIMITS.shortText),
    from: yearMonth,
    to: yearMonth,
    current: z.boolean().default(false),
    description: optionalText(CAREER_LIMITS.description),
  })
  .refine((entry) => !entry.from || !entry.to || entry.from <= entry.to, {
    message: 'from after to',
  })
export type CareerExperience = z.infer<typeof CareerExperienceSchema>

export const CareerEducationSchema = z
  .object({
    what: requiredText(CAREER_LIMITS.shortText),
    where: optionalText(CAREER_LIMITS.shortText),
    from: yearMonth,
    to: yearMonth,
    completed: z.boolean().nullable().default(null),
    recognisedInCh: z.enum(RECOGNITION_STATES).nullable().default(null),
  })
  .refine((entry) => !entry.from || !entry.to || entry.from <= entry.to, {
    message: 'from after to',
  })
export type CareerEducation = z.infer<typeof CareerEducationSchema>

/** What the client saves. Every field optional; omitted lists are empty. */
export const CareerProfileInputSchema = z.object({
  headline: optionalText(CAREER_LIMITS.headline),
  summary: optionalText(CAREER_LIMITS.summary),
  goalTasks: z
    .array(z.enum(TASK_MIX_TASKS))
    .default([])
    .transform((tasks) => TASK_MIX_TASKS.filter((task) => tasks.includes(task))),
  goalRoles: textList(CAREER_LIMITS.maxGoalRoles),
  skills: textList(CAREER_LIMITS.maxSkills),
  languages: z
    .array(CareerLanguageSchema)
    .max(CAREER_LIMITS.maxLanguages)
    .default([])
    // One row per language. A second row for the same language is a typo,
    // and keeping the first is the least surprising answer.
    .transform((rows) => rows.filter((row, i) => rows.findIndex((r) => r.code === row.code) === i)),
  experience: z.array(CareerExperienceSchema).max(CAREER_LIMITS.maxExperience).default([]),
  education: z.array(CareerEducationSchema).max(CAREER_LIMITS.maxEducation).default([]),
  drivingLicences: z
    .array(z.enum(DRIVING_LICENCE_CATEGORIES))
    .default([])
    .transform((items) => DRIVING_LICENCE_CATEGORIES.filter((c) => items.includes(c))),
  hoursPerWeek: z.number().int().min(1).max(CAREER_LIMITS.maxHoursPerWeek).nullable().default(null),
  availableFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  supportLevel: z.enum(CAREER_SUPPORT_LEVELS).default(DEFAULT_CAREER_SUPPORT_LEVEL),
  shareWithCoaches: z.boolean().default(true),
  shareWithHousemates: z.boolean().default(false),
  cvName: optionalText(CAREER_LIMITS.shortText),
  cvEmail: z
    .string()
    .trim()
    .max(CAREER_LIMITS.shortText)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null)
    .refine((value) => value === null || z.email().safeParse(value).success, {
      message: 'email',
    }),
  cvPhone: optionalText(40),
  cvPlace: optionalText(CAREER_LIMITS.shortText),
  cvIncludePhoto: z.boolean().default(false),
})
export type CareerProfileInput = z.infer<typeof CareerProfileInputSchema>

/** The profile as the app reads it — the stored row, normalised. */
export type CareerProfile = CareerProfileInput

/** Every field empty: what a client sees before they write anything. */
export function emptyCareerProfile(): CareerProfile {
  return CareerProfileInputSchema.parse({})
}

/**
 * Read a stored row defensively. The list columns are JSON, not types: an
 * entry that no longer validates (a limit tightened, a field renamed) is
 * dropped rather than allowed to break the page or the CV.
 */
export function readCareerProfile(row: Record<string, unknown> | null | undefined): CareerProfile {
  if (!row) return emptyCareerProfile()
  const list = <T>(value: unknown, schema: z.ZodType<T>): T[] =>
    Array.isArray(value)
      ? value.flatMap((item) => {
          const parsed = schema.safeParse(item)
          return parsed.success ? [parsed.data] : []
        })
      : []
  const parsed = CareerProfileInputSchema.safeParse({
    headline: row.headline ?? null,
    summary: row.summary ?? null,
    goalTasks: list(row.goalTasks, z.enum(TASK_MIX_TASKS)),
    goalRoles: list(row.goalRoles, z.string()),
    skills: list(row.skills, z.string()),
    languages: list(row.languages, CareerLanguageSchema),
    experience: list(row.experience, CareerExperienceSchema),
    education: list(row.education, CareerEducationSchema),
    drivingLicences: list(row.drivingLicences, z.enum(DRIVING_LICENCE_CATEGORIES)),
    hoursPerWeek: row.hoursPerWeek ?? null,
    availableFrom: row.availableFrom ?? null,
    supportLevel: isCareerSupportLevel(row.supportLevel)
      ? row.supportLevel
      : DEFAULT_CAREER_SUPPORT_LEVEL,
    shareWithCoaches: row.shareWithCoaches !== false,
    shareWithHousemates: row.shareWithHousemates === true,
    cvName: row.cvName ?? null,
    cvEmail: row.cvEmail ?? null,
    cvPhone: row.cvPhone ?? null,
    cvPlace: row.cvPlace ?? null,
    cvIncludePhoto: row.cvIncludePhoto === true,
  })
  return parsed.success ? parsed.data : emptyCareerProfile()
}

/** Has the client written anything a CV or a coach could use? */
export function careerProfileHasContent(profile: CareerProfile): boolean {
  return Boolean(
    profile.headline ||
    profile.summary ||
    profile.goalTasks.length ||
    profile.goalRoles.length ||
    profile.skills.length ||
    profile.languages.length ||
    profile.experience.length ||
    profile.education.length,
  )
}

/* ------------------------------------------------------------------ *
 * Staff wording (the staff side is German; the portal reads i18n keys)
 * ------------------------------------------------------------------ */

export const CAREER_SUPPORT_LEVEL_STAFF_TEXT: Record<CareerSupportLevelId, string> = {
  WITH_A_COACH: 'Mit Coach',
  WITH_A_CHECK: 'Mit Prüfung',
  ON_MY_OWN: 'Selbständig',
}

export const CAREER_SUPPORT_LEVEL_STAFF_HINTS: Record<CareerSupportLevelId, string> = {
  WITH_A_COACH: 'Wünscht, dass der Coach passende Plätze vorschlägt.',
  WITH_A_CHECK: 'Sucht selbst; der Coach schaut Bewerbungen an, bevor sie rausgehen.',
  ON_MY_OWN: 'Sucht und bewirbt sich selbst; meldet sich bei Fragen.',
}

export const RECOGNITION_STAFF_TEXT: Record<RecognitionStateId, string> = {
  YES: 'in der Schweiz anerkannt',
  IN_PROGRESS: 'Anerkennung läuft',
  NO: 'nicht anerkannt',
}

export const CAREER_PANEL_TEXT = {
  title: 'Laufbahn',
  subtitle: 'Was die Person selbst über Ziele, Sprachen und Erfahrung angibt.',
  supportLevel: 'Gewünschte Unterstützung',
  supportLevelNote:
    'Von der Person selbst gewählt — sagt, welche Hilfe sie möchte. Keine Einstufung.',
  notShared:
    'Die Person hat ihr Laufbahnprofil und ihre Lebensläufe nicht für das Team freigegeben.',
  empty: 'Die Person hat noch kein Laufbahnprofil ausgefüllt.',
  headline: 'In einem Satz',
  goals: 'Ziele',
  goalTasks: 'Gesuchte Tätigkeiten',
  goalRoles: 'Gesuchte Stellen',
  languages: 'Sprachen',
  native: 'Erstsprache',
  experience: 'Berufserfahrung',
  education: 'Ausbildung',
  completed: 'abgeschlossen',
  notCompleted: 'nicht abgeschlossen',
  skills: 'Kenntnisse',
  availability: 'Verfügbarkeit',
  hoursPerWeek: 'Std./Woche',
  from: 'ab',
  drivingLicence: 'Führerausweis',
  today: 'heute',
  cvFiles: 'Lebensläufe der Person',
  noCvFiles: 'Keine hochgeladenen Lebensläufe.',
  generate: 'Lebenslauf erstellen',
  generateHint: 'Aus dem Profil, ohne Ergänzungen. Leere Abschnitte fehlen.',
} as const
