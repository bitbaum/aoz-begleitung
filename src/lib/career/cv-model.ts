/**
 * The CV as a document model — pure, and the one thing both renderers read.
 *
 * Deciding what goes on the page happens HERE, once; the PDF and the Word
 * renderer only lay it out. So "nothing invented, empty sections omitted"
 * is one rule with one test, not two renderers that each have to remember.
 *
 * The labels are the CV's language (de/en/fr), not the reader's: a client
 * reading the portal in Arabic generates a German CV for a Zurich employer.
 */

import {
  type CareerProfile,
  type CareerLanguageLevelId,
  type CvLanguageId,
  type RecognitionStateId,
} from '@/lib/config/career'

const INTL_TAG: Record<CvLanguageId, string> = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' }

export const CV_TEXT: Record<
  CvLanguageId,
  {
    documentTitle: string
    profile: string
    experience: string
    education: string
    languages: string
    skills: string
    further: string
    drivingLicence: string
    availability: string
    availableFrom: string
    hoursPerWeek: string
    present: string
    native: string
    completed: string
    notCompleted: string
    recognition: Record<RecognitionStateId, string>
  }
> = {
  de: {
    documentTitle: 'Lebenslauf',
    profile: 'Profil',
    experience: 'Berufserfahrung',
    education: 'Ausbildung',
    languages: 'Sprachen',
    skills: 'Kenntnisse',
    further: 'Weitere Angaben',
    drivingLicence: 'Führerausweis',
    availability: 'Verfügbarkeit',
    availableFrom: 'ab',
    hoursPerWeek: 'Stunden pro Woche',
    present: 'heute',
    native: 'Muttersprache',
    completed: 'abgeschlossen',
    notCompleted: 'nicht abgeschlossen',
    recognition: {
      YES: 'in der Schweiz anerkannt',
      IN_PROGRESS: 'Anerkennung in der Schweiz läuft',
      NO: 'in der Schweiz nicht anerkannt',
    },
  },
  en: {
    documentTitle: 'Curriculum vitae',
    profile: 'Profile',
    experience: 'Work experience',
    education: 'Education',
    languages: 'Languages',
    skills: 'Skills',
    further: 'Further information',
    drivingLicence: 'Driving licence',
    availability: 'Availability',
    availableFrom: 'from',
    hoursPerWeek: 'hours per week',
    present: 'present',
    native: 'native',
    completed: 'completed',
    notCompleted: 'not completed',
    recognition: {
      YES: 'recognised in Switzerland',
      IN_PROGRESS: 'recognition in Switzerland in progress',
      NO: 'not recognised in Switzerland',
    },
  },
  fr: {
    documentTitle: 'Curriculum vitae',
    profile: 'Profil',
    experience: 'Expérience professionnelle',
    education: 'Formation',
    languages: 'Langues',
    skills: 'Compétences',
    further: 'Autres informations',
    drivingLicence: 'Permis de conduire',
    availability: 'Disponibilité',
    availableFrom: 'dès le',
    hoursPerWeek: 'heures par semaine',
    present: "aujourd'hui",
    native: 'langue maternelle',
    completed: 'terminée',
    notCompleted: 'non terminée',
    recognition: {
      YES: 'reconnue en Suisse',
      IN_PROGRESS: 'reconnaissance en Suisse en cours',
      NO: 'non reconnue en Suisse',
    },
  },
}

export interface CvEntry {
  /** "03.2019 – 06.2021", or null when no dates were given. */
  period: string | null
  title: string
  /** Organisation · place, or school · place. */
  subtitle: string | null
  /** Extra facts in one line ("completed · recognised in Switzerland"). */
  note: string | null
  description: string | null
}

export interface CvSection {
  id: 'profile' | 'experience' | 'education' | 'languages' | 'skills' | 'further'
  title: string
  /** Paragraph sections (profile, skills). */
  text?: string
  /** Timeline sections (experience, education). */
  entries?: CvEntry[]
  /** Label/value rows (languages, further information). */
  rows?: { label: string; value: string }[]
}

export interface CvModel {
  language: CvLanguageId
  documentTitle: string
  name: string
  headline: string | null
  contact: string[]
  sections: CvSection[]
  photo: boolean
}

/** "2019" or "03.2019" / "03/2019" in the CV's language. */
export function formatYearMonth(value: string | null, language: CvLanguageId): string | null {
  if (!value) return null
  const [year, month] = value.split('-')
  if (!month) return year
  // Written out rather than left to Intl: ICU renders de-CH as "03/2019",
  // while a Swiss CV writes "03.2019" (German and French alike).
  return language === 'en' ? `${month}/${year}` : `${month}.${year}`
}

function period(
  from: string | null,
  to: string | null,
  current: boolean,
  language: CvLanguageId,
): string | null {
  const start = formatYearMonth(from, language)
  const end = current ? CV_TEXT[language].present : formatYearMonth(to, language)
  if (start && end) return `${start} – ${end}`
  if (start) return start
  return end
}

function joined(parts: (string | null | undefined)[], separator = ' · '): string | null {
  const present = parts.filter((part): part is string => Boolean(part && part.trim()))
  return present.length > 0 ? present.join(separator) : null
}

export function languageName(code: string, language: CvLanguageId): string {
  try {
    return new Intl.DisplayNames([INTL_TAG[language]], { type: 'language' }).of(code) ?? code
  } catch {
    return code
  }
}

function levelText(level: CareerLanguageLevelId, language: CvLanguageId): string {
  return level === 'NATIVE' ? CV_TEXT[language].native : level
}

/** "1. März 2027" — the CV's language, never the reader's. */
function formatDay(value: string, language: CvLanguageId): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Intl.DateTimeFormat(INTL_TAG[language], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)))
}

/**
 * Build the CV. `fallbackName` is the resident's display name, used when the
 * client typed no name for the CV; with neither, the heading is the document
 * title alone — a code is never printed on a CV.
 */
export function buildCvModel(input: {
  profile: CareerProfile
  language: CvLanguageId
  fallbackName: string | null
  hasPhoto: boolean
}): CvModel {
  const { profile, language } = input
  const text = CV_TEXT[language]
  const sections: CvSection[] = []

  if (profile.summary) sections.push({ id: 'profile', title: text.profile, text: profile.summary })

  if (profile.experience.length > 0) {
    sections.push({
      id: 'experience',
      title: text.experience,
      entries: profile.experience.map((entry) => ({
        period: period(entry.from, entry.to, entry.current, language),
        title: entry.role,
        subtitle: joined([entry.organisation, entry.place]),
        note: null,
        description: entry.description,
      })),
    })
  }

  if (profile.education.length > 0) {
    sections.push({
      id: 'education',
      title: text.education,
      entries: profile.education.map((entry) => ({
        period: period(entry.from, entry.to, false, language),
        title: entry.what,
        subtitle: entry.where,
        note: joined([
          entry.completed === true
            ? text.completed
            : entry.completed === false
              ? text.notCompleted
              : null,
          entry.recognisedInCh ? text.recognition[entry.recognisedInCh] : null,
        ]),
        description: null,
      })),
    })
  }

  if (profile.languages.length > 0) {
    sections.push({
      id: 'languages',
      title: text.languages,
      rows: profile.languages.map((row) => ({
        label: languageName(row.code, language),
        value: levelText(row.level, language),
      })),
    })
  }

  if (profile.skills.length > 0) {
    sections.push({ id: 'skills', title: text.skills, text: profile.skills.join(', ') })
  }

  const further: { label: string; value: string }[] = []
  if (profile.drivingLicences.length > 0) {
    further.push({ label: text.drivingLicence, value: profile.drivingLicences.join(', ') })
  }
  const availability = joined(
    [
      profile.availableFrom
        ? `${text.availableFrom} ${formatDay(profile.availableFrom, language)}`
        : null,
      profile.hoursPerWeek ? `${profile.hoursPerWeek} ${text.hoursPerWeek}` : null,
    ],
    ', ',
  )
  if (availability) further.push({ label: text.availability, value: availability })
  if (further.length > 0) sections.push({ id: 'further', title: text.further, rows: further })

  const name = profile.cvName ?? input.fallbackName?.trim() ?? ''

  return {
    language,
    documentTitle: text.documentTitle,
    name: name || text.documentTitle,
    headline: profile.headline,
    contact: [profile.cvPlace, profile.cvPhone, profile.cvEmail].filter((part): part is string =>
      Boolean(part),
    ),
    sections,
    photo: profile.cvIncludePhoto && input.hasPhoto,
  }
}

/**
 * Characters the PDF's built-in font cannot draw. The PDF uses the standard
 * Helvetica, whose encoding (WinAnsi) is Latin-1 plus a few extra letters and
 * marks (Š Ž Œ Ÿ ƒ, dashes, quotes, €, ™); anything else — ş ğ ł ć, Cyrillic,
 * Greek, Arabic, Ge'ez — is dropped. The portal warns before generating, and
 * the Word file has no such limit.
 *
 * Why not an embedded Unicode font: the only one that ships with the app is
 * Inter in @bitbaum/design-tokens, and that is WOFF2 (Latin + Latin-Ext
 * subsets only, variable weight). react-pdf's subsetter (fontkit 3) crashes on
 * those WOFF2 glyphs, and a variable font gives no real bold. A static TTF has
 * to ship in that package first.
 */
export function cvTextOutsidePdfFont(model: CvModel): boolean {
  const all = [
    model.name,
    model.headline ?? '',
    ...model.contact,
    ...model.sections.flatMap((section) => [
      section.text ?? '',
      ...(section.entries ?? []).flatMap((e) => [
        e.title,
        e.subtitle ?? '',
        e.note ?? '',
        e.description ?? '',
      ]),
      ...(section.rows ?? []).flatMap((r) => [r.label, r.value]),
    ]),
  ].join('\n')
  // WinAnsi: Latin-1 plus the code points it maps into 0x80–0x9F.
  return /[^\u0000-ÿŠšŽžŒœŸƒˆ˜–—‘’‚“”„†‡•…‰‹›€™]/.test(all)
}

/** A safe file name: "Lebenslauf-Amina-K.pdf". */
export function cvFileName(model: CvModel, extension: 'pdf' | 'docx'): string {
  const base = [model.documentTitle, model.name !== model.documentTitle ? model.name : null]
    .filter(Boolean)
    .join('-')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return `${base || 'CV'}.${extension}`
}
