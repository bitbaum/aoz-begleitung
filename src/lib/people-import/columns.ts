/**
 * Which column of somebody's list means what. An organisation brings the list
 * it has, with its own headings: they are recognised here, and a column nobody
 * recognises is named to the person importing, never guessed.
 */
import { CARE_ROLE_LABELS, CARE_ROLES, type CareRoleId } from '@/lib/config/care'
import { RESIDENT_FACTORS } from '@/lib/config/resident-factors'

/** Facts whose value is one of a fixed set, or a number on a scale. */
export const FACT_FIELDS = [
  'gender',
  'familyStatus',
  'sleepSchedule',
  'noiseTolerance',
  'cleanlinessPractice',
  'cleanlinessExpectation',
  'chaosTolerance',
  'socialStyle',
  'smokingStatus',
  'mobilityNeeds',
] as const
export type FactField = (typeof FACT_FIELDS)[number]

export type ColumnField =
  | 'code'
  | 'name'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'languages'
  | 'ageRange'
  | 'birth'
  | FactField
  | `contact:${CareRoleId}`

/** Upper case, accents, points and gaps make no difference between headings. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '')

const HEADINGS: Partial<Record<ColumnField, readonly string[]>> = {
  code: ['Code', 'ID', 'Nummer', 'Nr', 'Klientennummer', 'Dossiernummer', 'Fallnummer', 'Number'],
  name: ['Name', 'Vor- und Nachname', 'Name Vorname', 'Vollständiger Name', 'Full name', 'Person'],
  firstName: ['Vorname', 'Rufname', 'First name', 'Given name', 'Prénom', 'displayName'],
  lastName: ['Nachname', 'Familienname', 'Last name', 'Surname', 'Family name', 'Nom'],
  email: ['E-Mail', 'E-Mail-Adresse', 'Mail', 'Email address', 'Courriel'],
  languages: ['Sprachen', 'Sprache', 'Muttersprache', 'Languages', 'Language', 'Langue', 'Langues'],
  ageRange: ['Altersgruppe', 'Alter', 'Age', 'Âge', 'ageRange'],
  birth: [
    'Geburtsdatum',
    'Geburtstag',
    'Jahrgang',
    'Geb',
    'Date of birth',
    'Birthday',
    'Naissance',
  ],
  gender: ['Geschlecht', 'Gender', 'Sex', 'Sexe', 'Anrede'],
}

const CONTACT_HEADINGS: Record<CareRoleId, readonly string[]> = {
  HOUSING: [
    'Betreuung',
    'Betreuer',
    'Betreuerin',
    'Bezugsperson',
    'Wohnbegleitung',
    'Contact person',
  ],
  SOCIAL: [
    'Sozialarbeit',
    'Sozialarbeiter',
    'Sozialarbeiterin',
    'Fallführung',
    'Case manager',
    'Social worker',
  ],
  JOB: ['Jobcoach', 'Jobcoaching', 'Arbeitsintegration', 'Job coach'],
  VOLUNTEERING: ['Freiwilligenarbeit', 'Freiwilligenkoordination', 'Volunteering'],
}

const FIELD_OF = new Map<string, ColumnField>()
for (const [field, headings] of Object.entries(HEADINGS)) {
  for (const heading of headings) FIELD_OF.set(plain(heading), field as ColumnField)
}
for (const role of CARE_ROLES) {
  for (const heading of [...CONTACT_HEADINGS[role], CARE_ROLE_LABELS[role]]) {
    FIELD_OF.set(plain(heading), `contact:${role}`)
  }
}
for (const field of FACT_FIELDS) {
  FIELD_OF.set(plain(field), field)
  FIELD_OF.set(plain(RESIDENT_FACTORS[field].label), field)
}

export function fieldOfHeading(heading: string): ColumnField | null {
  const key = plain(heading)
  return FIELD_OF.get(key) ?? FIELD_OF.get(key.replace(/innen$|in$/, '')) ?? null
}

const COLUMN_NAMES: Record<Exclude<ColumnField, FactField | `contact:${CareRoleId}`>, string> = {
  code: 'Code',
  name: 'Name',
  firstName: 'Vorname',
  lastName: 'Nachname',
  email: 'E-Mail',
  languages: 'Sprachen',
  ageRange: 'Altersgruppe',
  birth: 'Altersgruppe, aus dem Geburtsdatum',
}

/** What a recognised column fills, in the team's words. */
export function nameOfField(field: ColumnField): string {
  if (field.startsWith('contact:')) return CARE_ROLE_LABELS[field.slice(8) as CareRoleId]
  return field in COLUMN_NAMES
    ? COLUMN_NAMES[field as keyof typeof COLUMN_NAMES]
    : RESIDENT_FACTORS[field].label
}

/** The headings of the empty list somebody can start from. */
export const TEMPLATE_HEADINGS = [
  'Vorname',
  'Nachname',
  'E-Mail',
  'Sprachen',
  'Geburtsdatum',
  'Geschlecht',
]
