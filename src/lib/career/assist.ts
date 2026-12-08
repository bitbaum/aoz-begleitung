/**
 * "Fill my profile from my CV" — the AI helper's rules, pure except for
 * reading text out of a file.
 *
 * ## How it stays honest
 *
 * - It runs on @fleet/ai-forms, so the model may only return the fields named
 *   below, with the option values allowed, and nothing else.
 * - It PROPOSES. The route returns a proposal; the portal shows each entry
 *   with a tick box; nothing reaches the profile until the client confirms and
 *   then saves. There is no code path from the model to the database.
 * - It never decides the things that are the client's to decide: support
 *   level, sharing, job goals, availability and what goes on the CV are not
 *   fields the model sees.
 * - Contact details are removed before the text leaves (`redactContactDetails`):
 *   the profile has no use for them, so the provider gets none.
 *
 * ai-forms fills FLAT forms, and a CV is lists. So each list is offered as a
 * fixed number of numbered slots (`experience1Role` …) and folded back into
 * entries here. Slots the model leaves empty are simply not entries.
 */

import type { FieldSpec, FormTarget } from '@fleet/ai-forms'
import {
  CAREER_LANGUAGE_CODES,
  CAREER_LANGUAGE_LEVELS,
  CAREER_LIMITS,
  CareerEducationSchema,
  CareerExperienceSchema,
  CareerLanguageSchema,
  DRIVING_LICENCE_CATEGORIES,
  RECOGNITION_STATES,
  type CareerEducation,
  type CareerExperience,
  type CareerLanguage,
  type CareerProfile,
  type DrivingLicenceCategoryId,
} from '@/lib/config/career'

export const ASSIST_SLOTS = { experience: 8, education: 6, languages: 8 } as const

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

const DATE_HINT = 'Nur Jahr («2019») oder Jahr und Monat («2019-03»), wie im Text. Sonst leer.'

export const CV_ASSIST_FIELDS: readonly FieldSpec[] = [
  {
    name: 'headline',
    label: 'In einem Satz',
    type: 'text',
    maxLength: CAREER_LIMITS.headline,
    hint: 'Beruf oder Tätigkeit, wie der Lebenslauf sie selbst nennt, z.B. «Elektriker mit 8 Jahren Erfahrung». Keine Bewertung.',
  },
  {
    name: 'summary',
    label: 'Profil',
    type: 'textarea',
    maxLength: CAREER_LIMITS.summary,
    hint: 'Nur wenn der Lebenslauf einen Profil- oder Über-mich-Text hat: diesen sinngemäss übernehmen. Sonst leer.',
  },
  {
    name: 'skills',
    label: 'Kenntnisse',
    type: 'tags',
    hint: 'Fachliche Kenntnisse und Werkzeuge, die im Text stehen (z.B. «Excel», «Schweissen»). Keine Charaktereigenschaften erfinden.',
  },
  {
    name: 'drivingLicences',
    label: 'Führerausweis',
    type: 'multiselect',
    options: DRIVING_LICENCE_CATEGORIES.map((value) => ({ value })),
    hint: 'Nur Kategorien, die ausdrücklich genannt sind.',
  },
  ...range(ASSIST_SLOTS.languages).flatMap((n): FieldSpec[] => [
    {
      name: `language${n}Code`,
      label: `Sprache ${n}`,
      type: 'select',
      options: CAREER_LANGUAGE_CODES.map((value) => ({ value })),
      hint: 'ISO-Code der Sprache.',
    },
    {
      name: `language${n}Level`,
      label: `Sprache ${n}: Niveau`,
      type: 'select',
      options: CAREER_LANGUAGE_LEVELS.map((value) => ({ value })),
      hint: 'NATIVE nur bei «Muttersprache»/«native». Ein GER-Niveau nur, wenn es so dasteht. Steht kein Niveau da: Sprache und Niveau leer lassen.',
    },
  ]),
  ...range(ASSIST_SLOTS.experience).flatMap((n): FieldSpec[] => [
    {
      name: `experience${n}Role`,
      label: `Stelle ${n}: Tätigkeit`,
      type: 'text',
      maxLength: CAREER_LIMITS.shortText,
    },
    {
      name: `experience${n}Organisation`,
      label: `Stelle ${n}: Arbeitgeber`,
      type: 'text',
      maxLength: CAREER_LIMITS.shortText,
    },
    {
      name: `experience${n}Place`,
      label: `Stelle ${n}: Ort`,
      type: 'text',
      maxLength: CAREER_LIMITS.shortText,
    },
    { name: `experience${n}From`, label: `Stelle ${n}: von`, type: 'text', hint: DATE_HINT },
    { name: `experience${n}To`, label: `Stelle ${n}: bis`, type: 'text', hint: DATE_HINT },
    {
      name: `experience${n}Current`,
      label: `Stelle ${n}: dauert an`,
      type: 'boolean',
      hint: 'Nur wenn «heute», «bis jetzt» oder ähnlich dasteht.',
    },
    {
      name: `experience${n}Description`,
      label: `Stelle ${n}: Aufgaben`,
      type: 'textarea',
      maxLength: CAREER_LIMITS.description,
    },
  ]),
  ...range(ASSIST_SLOTS.education).flatMap((n): FieldSpec[] => [
    {
      name: `education${n}What`,
      label: `Ausbildung ${n}: Abschluss oder Kurs`,
      type: 'text',
      maxLength: CAREER_LIMITS.shortText,
    },
    {
      name: `education${n}Where`,
      label: `Ausbildung ${n}: Schule oder Ort`,
      type: 'text',
      maxLength: CAREER_LIMITS.shortText,
    },
    { name: `education${n}From`, label: `Ausbildung ${n}: von`, type: 'text', hint: DATE_HINT },
    { name: `education${n}To`, label: `Ausbildung ${n}: bis`, type: 'text', hint: DATE_HINT },
    {
      name: `education${n}Completed`,
      label: `Ausbildung ${n}: abgeschlossen`,
      type: 'boolean',
      hint: 'Nur wenn der Text es sagt.',
    },
    {
      name: `education${n}Recognised`,
      label: `Ausbildung ${n}: in der Schweiz anerkannt`,
      type: 'select',
      options: RECOGNITION_STATES.map((value) => ({ value })),
      hint: 'Nur wenn der Text eine Anerkennung in der Schweiz ausdrücklich nennt. Sonst leer.',
    },
  ]),
]

export const CV_ASSIST_FORM: FormTarget = {
  key: 'career-from-cv',
  name: 'Laufbahnprofil aus einem Lebenslauf',
  fields: CV_ASSIST_FIELDS,
  maxTokens: 3500,
  temperature: 0.1,
  instructions: [
    'Die Eingabe ist der Lebenslauf einer Person, in einer beliebigen Sprache. Übertrage nur, was dort tatsächlich steht.',
    'Lass jedes Feld leer, das der Text nicht hergibt. Erfinde keine Daten, Arbeitgeber, Niveaus oder Abschlüsse; eine Lücke ist besser als eine Vermutung.',
    'Stellen und Ausbildungen in der Reihenfolge des Lebenslaufs, die neueste zuerst. Fülle die Plätze von 1 an ohne Lücke.',
    'Schreibe nichts über die Person selbst: keine Herkunft, keine Nationalität, kein Alter, keinen Aufenthaltsstatus, keine Religion, keine Gesundheit und keine Bewertung ihrer Eignung.',
    'Texte (Tätigkeit, Aufgaben, Profil) in der Sprache des Lebenslaufs übernehmen, nicht übersetzen.',
  ],
}

/** The sentinel messages ai-forms returns on failure — codes, so the portal can translate them. */
export const ASSIST_FAILURE_CODES = {
  tooShort: () => 'tooShort',
  noFields: 'unavailable',
  unavailable: 'unavailable',
  unreadable: 'unreadable',
  nothingChanged: () => 'nothingFound',
  updated: () => '',
  badBody: 'unavailable',
  unknownForm: () => 'unavailable',
  nothingToReview: 'unavailable',
  noSuggestions: 'unavailable',
} as const

const KNOWN_CODES = new Set(['tooShort', 'unavailable', 'unreadable', 'nothingFound'])

/** Any failure the assistant reports, as one of the portal's codes. */
export function assistFailureCode(error: string): string {
  return KNOWN_CODES.has(error) ? error : 'unavailable'
}

/**
 * Remove e-mail addresses and phone numbers before the text leaves the
 * product. The profile has no field for them, so sending them would only
 * hand the provider data it cannot use.
 */
export function redactContactDetails(text: string): string {
  return text
    .replace(/[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/g, '[E-Mail]')
    .replace(/(?:\+|\b0)[\d ()./-]{8,20}\d/g, (candidate) =>
      looksLikePhone(candidate) ? '[Telefon]' : candidate,
    )
}

/**
 * A phone number starts with + or 0 and has at least nine digits. A CV is
 * full of digit runs that are NOT phones — "03.2019 – 06.2021" starts with a
 * zero too — and redacting a date would cost the profile its timeline.
 */
function looksLikePhone(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, '')
  if (digits.length < 9 || digits.length > 15) return false
  return !/[./-]\s*(19|20)\d{2}\b/.test(candidate)
}

/** The text that goes to the model: contact details out, length capped. */
export function prepareAssistText(text: string): string {
  // Capped first: redaction only shortens, and no regex should walk a novel.
  return redactContactDetails(text.slice(0, CAREER_LIMITS.maxAssistText))
    .replace(/[ \t]+\n/g, '\n')
    .trim()
}

/* ------------------------------------------------------------------ *
 * Folding the slots back into a proposal
 * ------------------------------------------------------------------ */

export interface CareerProposal {
  headline: string | null
  summary: string | null
  skills: string[]
  drivingLicences: DrivingLicenceCategoryId[]
  languages: CareerLanguage[]
  experience: CareerExperience[]
  education: CareerEducation[]
}

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null

const bool = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null)

/**
 * The model's flat values, as entries the client can confirm. Every entry is
 * validated by the same schema a save uses, so a proposal can never contain
 * something the profile would refuse; an invalid date is dropped, not the entry.
 */
export function proposalFromValues(values: Record<string, unknown>): CareerProposal {
  const languages = range(ASSIST_SLOTS.languages).flatMap((n) => {
    const parsed = CareerLanguageSchema.safeParse({
      code: str(values[`language${n}Code`]),
      level: str(values[`language${n}Level`]),
    })
    return parsed.success ? [parsed.data] : []
  })

  const dateOrNull = (value: unknown) => {
    const s = str(value)
    return s && /^(19|20)\d{2}(-(0[1-9]|1[0-2]))?$/.test(s) ? s : null
  }
  const ordered = (from: string | null, to: string | null) =>
    from && to && from > to ? { from: null, to: null } : { from, to }

  const experience = range(ASSIST_SLOTS.experience).flatMap((n) => {
    const { from, to } = ordered(
      dateOrNull(values[`experience${n}From`]),
      dateOrNull(values[`experience${n}To`]),
    )
    const parsed = CareerExperienceSchema.safeParse({
      role: str(values[`experience${n}Role`]) ?? '',
      organisation: str(values[`experience${n}Organisation`]),
      place: str(values[`experience${n}Place`]),
      from,
      to,
      current: bool(values[`experience${n}Current`]) ?? false,
      description: str(values[`experience${n}Description`]),
    })
    return parsed.success ? [parsed.data] : []
  })

  const education = range(ASSIST_SLOTS.education).flatMap((n) => {
    const { from, to } = ordered(
      dateOrNull(values[`education${n}From`]),
      dateOrNull(values[`education${n}To`]),
    )
    const parsed = CareerEducationSchema.safeParse({
      what: str(values[`education${n}What`]) ?? '',
      where: str(values[`education${n}Where`]),
      from,
      to,
      completed: bool(values[`education${n}Completed`]),
      recognisedInCh: str(values[`education${n}Recognised`]),
    })
    return parsed.success ? [parsed.data] : []
  })

  const skills = Array.isArray(values.skills)
    ? values.skills
        .map(str)
        .filter((s): s is string => s !== null)
        .map((s) => s.slice(0, CAREER_LIMITS.listItem))
        .slice(0, CAREER_LIMITS.maxSkills)
    : []

  const drivingLicences = Array.isArray(values.drivingLicences)
    ? DRIVING_LICENCE_CATEGORIES.filter((c) => (values.drivingLicences as unknown[]).includes(c))
    : []

  return {
    headline: str(values.headline)?.slice(0, CAREER_LIMITS.headline) ?? null,
    summary: str(values.summary)?.slice(0, CAREER_LIMITS.summary) ?? null,
    skills,
    drivingLicences,
    languages,
    experience,
    education,
  }
}

export function proposalIsEmpty(proposal: CareerProposal): boolean {
  return (
    !proposal.headline &&
    !proposal.summary &&
    proposal.skills.length === 0 &&
    proposal.drivingLicences.length === 0 &&
    proposal.languages.length === 0 &&
    proposal.experience.length === 0 &&
    proposal.education.length === 0
  )
}

/* ------------------------------------------------------------------ *
 * Applying what the client ticked
 * ------------------------------------------------------------------ */

/** Which proposed items the client ticked, by list and index. */
export interface ProposalSelection {
  headline: boolean
  summary: boolean
  skills: boolean
  drivingLicences: boolean
  languages: number[]
  experience: number[]
  education: number[]
}

/** Ticked by default: everything new; a headline or summary only where the field is empty. */
export function defaultSelection(
  proposal: CareerProposal,
  current: CareerProfile,
): ProposalSelection {
  const indices = (n: number) => Array.from({ length: n }, (_, i) => i)
  return {
    headline: Boolean(proposal.headline) && !current.headline,
    summary: Boolean(proposal.summary) && !current.summary,
    skills: proposal.skills.length > 0,
    drivingLicences: proposal.drivingLicences.length > 0,
    languages: indices(proposal.languages.length).filter(
      (i) => !current.languages.some((row) => row.code === proposal.languages[i].code),
    ),
    experience: indices(proposal.experience.length).filter(
      (i) => !current.experience.some((row) => sameJob(row, proposal.experience[i])),
    ),
    education: indices(proposal.education.length).filter(
      (i) => !current.education.some((row) => sameEducation(row, proposal.education[i])),
    ),
  }
}

const norm = (value: string | null) => (value ?? '').trim().toLocaleLowerCase()
const sameJob = (a: CareerExperience, b: CareerExperience) =>
  norm(a.role) === norm(b.role) && norm(a.organisation) === norm(b.organisation)
const sameEducation = (a: CareerEducation, b: CareerEducation) =>
  norm(a.what) === norm(b.what) && norm(a.where) === norm(b.where)

/**
 * The profile with the ticked items added — still unsaved. Lists are appended
 * (an existing entry is never overwritten or removed), duplicates skipped,
 * and every list stays within its limit.
 */
export function applyProposal(
  current: CareerProfile,
  proposal: CareerProposal,
  selection: ProposalSelection,
): CareerProfile {
  const pick = <T>(items: T[], indices: number[]) => items.filter((_, i) => indices.includes(i))
  const newLanguages = pick(proposal.languages, selection.languages).filter(
    (row) => !current.languages.some((existing) => existing.code === row.code),
  )
  const newJobs = pick(proposal.experience, selection.experience).filter(
    (row) => !current.experience.some((existing) => sameJob(existing, row)),
  )
  const newEducation = pick(proposal.education, selection.education).filter(
    (row) => !current.education.some((existing) => sameEducation(existing, row)),
  )
  const skills = selection.skills
    ? [...current.skills, ...proposal.skills].filter(
        (skill, i, all) => all.findIndex((s) => norm(s) === norm(skill)) === i,
      )
    : current.skills

  return {
    ...current,
    headline: selection.headline && proposal.headline ? proposal.headline : current.headline,
    summary: selection.summary && proposal.summary ? proposal.summary : current.summary,
    skills: skills.slice(0, CAREER_LIMITS.maxSkills),
    drivingLicences: selection.drivingLicences
      ? DRIVING_LICENCE_CATEGORIES.filter(
          (c) => current.drivingLicences.includes(c) || proposal.drivingLicences.includes(c),
        )
      : current.drivingLicences,
    languages: [...current.languages, ...newLanguages].slice(0, CAREER_LIMITS.maxLanguages),
    experience: [...current.experience, ...newJobs].slice(0, CAREER_LIMITS.maxExperience),
    education: [...current.education, ...newEducation].slice(0, CAREER_LIMITS.maxEducation),
  }
}
