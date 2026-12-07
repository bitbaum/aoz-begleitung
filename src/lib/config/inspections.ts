/**
 * Inspections — kinds, intervals and the checklists an inspector fills. SSOT.
 *
 * The checklists are written in the SURVEY QUESTION SCHEMA
 * (`lib/surveys/questions.ts`): one form engine in the product, not two. An
 * inspection snapshots its template's questions when it is created, exactly as
 * a survey does, so editing a checklist here never rewrites one already out.
 *
 * Staff and inspector screens are German (the staff convention), but the
 * schema carries every portal language. `staffText` fills each language with
 * the German wording, which is honest — this form is never shown to a resident
 * — and keeps `surveyQuestionsSchema` the single validator.
 */

import type { LocalizedText, SurveyQuestion } from '@/lib/surveys/questions'

export const INSPECTION_KINDS = [
  'MOVE_OUT',
  'MOVE_IN',
  'PERIODIC_ELECTRICAL',
  'PERIODIC_FIRE_SAFETY',
  'PERIODIC_GENERAL',
  'OTHER',
] as const
export type InspectionKindId = (typeof INSPECTION_KINDS)[number]

export const INSPECTION_STATUSES = ['TO_SCHEDULE', 'SCHEDULED', 'DONE', 'CANCELLED'] as const
export type InspectionStatusId = (typeof INSPECTION_STATUSES)[number]

export const PERIODIC_INSPECTION_KINDS = [
  'PERIODIC_ELECTRICAL',
  'PERIODIC_FIRE_SAFETY',
  'PERIODIC_GENERAL',
] as const satisfies readonly InspectionKindId[]
export type PeriodicInspectionKind = (typeof PERIODIC_INSPECTION_KINDS)[number]

/**
 * How often each periodic inspection is due, in months.
 *
 * ⚠️ PLACEHOLDER DEFAULTS. The operator sets the real intervals: the legal
 * period for an electrical safety check depends on the building's use and is
 * set by the authority, and fire safety and general condition checks follow
 * the owner's contract. These numbers only make the "fällig" list work out of
 * the box; they are not a statement of what the law requires.
 */
export const PERIODIC_INTERVAL_MONTHS: Record<PeriodicInspectionKind, number> = {
  PERIODIC_ELECTRICAL: 60,
  PERIODIC_FIRE_SAFETY: 12,
  PERIODIC_GENERAL: 12,
}

/** A periodic inspection shows on the "fällig" list this many days before it is due. */
export const PERIODIC_DUE_SOON_DAYS = 60

/** The longest visit window a manager may book, in hours. */
export const MAX_INSPECTION_WINDOW_HOURS = 10

/** A finding list longer than this is a report, not a checklist. */
export const MAX_FINDINGS = 30
export const FINDING_TEXT_MAX = 1000

/** German in every portal language — see the file comment. */
export function staffText(de: string): LocalizedText {
  return { de, en: de, fr: de, uk: de, ru: de, ar: de, tr: de }
}

const CONDITION_STEPS = [
  { id: 'good', label: staffText('In Ordnung') },
  { id: 'wear', label: staffText('Normale Abnützung') },
  { id: 'damage', label: staffText('Schaden') },
]

const YES_NO = [
  { id: 'yes', label: staffText('Ja') },
  { id: 'no', label: staffText('Nein') },
]

function condition(id: string, prompt: string): SurveyQuestion {
  return { id, type: 'scale', prompt: staffText(prompt), steps: CONDITION_STEPS }
}

function yesNo(id: string, prompt: string): SurveyQuestion {
  return { id, type: 'single', prompt: staffText(prompt), options: YES_NO }
}

function note(id: string, prompt: string): SurveyQuestion {
  return { id, type: 'text', prompt: staffText(prompt) }
}

export interface InspectionTemplate {
  id: string
  kind: InspectionKindId
  title: string
  questions: SurveyQuestion[]
}

/** One template per kind. The id is stored on the inspection. */
export const INSPECTION_TEMPLATES: Record<InspectionKindId, InspectionTemplate> = {
  MOVE_OUT: {
    id: 'move-out-v1',
    kind: 'MOVE_OUT',
    title: 'Abnahme nach Auszug',
    questions: [
      condition('walls', 'Wände und Decke'),
      condition('floor', 'Boden'),
      condition('windows', 'Fenster und Storen'),
      condition('doors', 'Türen und Schloss'),
      condition('furniture', 'Möbel und Inventar'),
      yesNo('cleaned', 'Ist das Zimmer gereinigt?'),
      yesNo('keysReturned', 'Sind alle Schlüssel zurück?'),
      yesNo('readyToLet', 'Kann das Zimmer sofort wieder belegt werden?'),
      note('notes', 'Weitere Bemerkungen'),
    ],
  },
  MOVE_IN: {
    id: 'move-in-v1',
    kind: 'MOVE_IN',
    title: 'Übergabe bei Einzug',
    questions: [
      condition('walls', 'Wände und Decke'),
      condition('floor', 'Boden'),
      condition('furniture', 'Möbel und Inventar'),
      yesNo('keysHandedOver', 'Wurden die Schlüssel übergeben?'),
      yesNo('metersRead', 'Wurden die Zählerstände notiert?'),
      note('notes', 'Weitere Bemerkungen'),
    ],
  },
  PERIODIC_ELECTRICAL: {
    id: 'periodic-electrical-v1',
    kind: 'PERIODIC_ELECTRICAL',
    title: 'Periodische Elektrokontrolle',
    questions: [
      yesNo('fuseBox', 'Sicherungskasten zugänglich und beschriftet?'),
      yesNo('rcd', 'Fehlerstrom-Schutzschalter ausgelöst und in Ordnung?'),
      condition('sockets', 'Steckdosen und Schalter'),
      condition('fixtures', 'Leuchten und fest installierte Geräte'),
      yesNo('reportIssued', 'Wurde ein Sicherheitsnachweis ausgestellt?'),
      note('notes', 'Weitere Bemerkungen'),
    ],
  },
  PERIODIC_FIRE_SAFETY: {
    id: 'periodic-fire-safety-v1',
    kind: 'PERIODIC_FIRE_SAFETY',
    title: 'Periodische Brandschutzkontrolle',
    questions: [
      yesNo('smokeDetectors', 'Rauchmelder vorhanden und funktionstüchtig?'),
      yesNo('extinguisher', 'Feuerlöscher / Löschdecke vorhanden und geprüft?'),
      yesNo('escapeRoutes', 'Fluchtwege frei?'),
      condition('kitchen', 'Küche: Herd, Abzug, Steckdosen'),
      note('notes', 'Weitere Bemerkungen'),
    ],
  },
  PERIODIC_GENERAL: {
    id: 'periodic-general-v1',
    kind: 'PERIODIC_GENERAL',
    title: 'Periodische Wohnungskontrolle',
    questions: [
      condition('kitchen', 'Küche'),
      condition('bathroom', 'Bad und WC'),
      condition('rooms', 'Zimmer'),
      yesNo('mould', 'Feuchtigkeit oder Schimmel sichtbar?'),
      yesNo('heating', 'Heizung in Ordnung?'),
      note('notes', 'Weitere Bemerkungen'),
    ],
  },
  OTHER: {
    id: 'other-v1',
    kind: 'OTHER',
    title: 'Inspektion',
    questions: [condition('overall', 'Allgemeiner Zustand'), note('notes', 'Bemerkungen')],
  },
}

export function templateFor(kind: InspectionKindId): InspectionTemplate {
  return INSPECTION_TEMPLATES[kind]
}

/** Staff German. Residents see the dictionary's `housing.inspection.kind.*`. */
export const INSPECTION_KIND_LABELS: Record<InspectionKindId, string> = {
  MOVE_OUT: 'Abnahme nach Auszug',
  MOVE_IN: 'Übergabe bei Einzug',
  PERIODIC_ELECTRICAL: 'Elektrokontrolle',
  PERIODIC_FIRE_SAFETY: 'Brandschutzkontrolle',
  PERIODIC_GENERAL: 'Wohnungskontrolle',
  OTHER: 'Inspektion',
}

export const INSPECTION_STATUS_LABELS: Record<InspectionStatusId, string> = {
  TO_SCHEDULE: 'Zu planen',
  SCHEDULED: 'Geplant',
  DONE: 'Erledigt',
  CANCELLED: 'Abgesagt',
}
