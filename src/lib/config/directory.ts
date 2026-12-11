/**
 * The directory's kinds — DOMAIN CONFIGURATION, not schema (PRODUCT-STRATEGY §3.16).
 *
 * `DirectoryEntry.kind` is plain text validated against this list, so another
 * deployment swaps it without a migration: a student residence lists the
 * campus health service, a prison lists legal aid. Each kind may declare its
 * own attributes (validated with zod, stored in `DirectoryEntry.attributes`).
 *
 * Staff labels are German here; the portal reads the translated names through
 * `directory.kind.<id>` keys in the dictionaries.
 */

import { z } from 'zod'

export interface DirectoryKind {
  id: string
  /** Staff label (German). */
  label: string
  /** Groups the portal's "Wichtige Adressen" page and the client fact picker. */
  group: 'OFFICE' | 'HEALTH' | 'INSURANCE' | 'WORK' | 'SUPPORT' | 'OTHER'
  /** Per-kind facts. Every key optional: a blank form is not a "no". */
  attributes: z.ZodObject<z.ZodRawShape>
  /** Shown to clients on the portal page. Employers are for staff work, not a client list. */
  publicToClients: boolean
}

const health = z.object({
  takesNewPatients: z.boolean().optional(),
  wheelchairAccess: z.boolean().optional(),
})
const none = z.object({})

export const DIRECTORY_KINDS = [
  {
    id: 'CITY_OFFICE',
    label: 'Amt (Stadt)',
    group: 'OFFICE',
    attributes: none,
    publicToClients: true,
  },
  {
    id: 'CANTON_OFFICE',
    label: 'Amt (Kanton)',
    group: 'OFFICE',
    attributes: none,
    publicToClients: true,
  },
  {
    id: 'PARTNER_ORGANISATION',
    label: 'Partnerorganisation',
    group: 'SUPPORT',
    attributes: none,
    publicToClients: true,
  },
  {
    id: 'EMPLOYER',
    label: 'Arbeitgeber*in',
    group: 'WORK',
    attributes: none,
    publicToClients: false,
  },
  {
    id: 'DOCTOR',
    label: 'Hausarztpraxis',
    group: 'HEALTH',
    attributes: health,
    publicToClients: true,
  },
  {
    id: 'DENTIST',
    label: 'Zahnarztpraxis',
    group: 'HEALTH',
    attributes: health,
    publicToClients: true,
  },
  {
    id: 'THERAPIST',
    label: 'Therapie',
    group: 'HEALTH',
    attributes: health,
    publicToClients: true,
  },
  {
    id: 'PHARMACY',
    label: 'Apotheke',
    group: 'HEALTH',
    attributes: z.object({ openLate: z.boolean().optional() }),
    publicToClients: true,
  },
  {
    id: 'INSURER',
    label: 'Krankenkasse / Versicherung',
    group: 'INSURANCE',
    attributes: none,
    publicToClients: true,
  },
  {
    id: 'INTERPRETER',
    label: 'Dolmetschdienst',
    group: 'SUPPORT',
    attributes: z.object({ bookableByStaffOnly: z.boolean().optional() }),
    publicToClients: false,
  },
  {
    id: 'SCHOOL',
    label: 'Schule / Kursanbieter',
    group: 'SUPPORT',
    attributes: z.object({ freeCourses: z.boolean().optional() }),
    publicToClients: true,
  },
  {
    id: 'LEGAL_AID',
    label: 'Rechtsberatung',
    group: 'SUPPORT',
    attributes: z.object({ freeOfCharge: z.boolean().optional() }),
    publicToClients: true,
  },
  { id: 'OTHER', label: 'Andere', group: 'OTHER', attributes: none, publicToClients: true },
] as const satisfies readonly DirectoryKind[]

export type DirectoryKindId = (typeof DIRECTORY_KINDS)[number]['id']

export const DIRECTORY_KIND_IDS: readonly DirectoryKindId[] = DIRECTORY_KINDS.map((k) => k.id)

export function isDirectoryKind(value: string): value is DirectoryKindId {
  return (DIRECTORY_KIND_IDS as readonly string[]).includes(value)
}

export function directoryKind(id: DirectoryKindId): DirectoryKind {
  return DIRECTORY_KINDS.find((k) => k.id === id)!
}

/** Staff labels by kind id. */
export const DIRECTORY_KIND_LABELS = Object.fromEntries(
  DIRECTORY_KINDS.map((k) => [k.id, k.label]),
) as Record<DirectoryKindId, string>

/** Which kinds a client may pick for each of their own facts. */
export const HEALTH_CONTACT_KINDS: readonly DirectoryKindId[] = DIRECTORY_KINDS.filter(
  (k) => k.group === 'HEALTH',
).map((k) => k.id)
export const INSURANCE_KINDS: readonly DirectoryKindId[] = ['INSURER']
export const LEGAL_CONTACT_KINDS: readonly DirectoryKindId[] = ['LEGAL_AID']

export const CLIENT_VISIBLE_KINDS: readonly DirectoryKindId[] = DIRECTORY_KINDS.filter(
  (k) => k.publicToClients,
).map((k) => k.id)

/** German names for the boolean attributes, for the staff form and list. */
export const DIRECTORY_ATTRIBUTE_LABELS: Record<string, string> = {
  takesNewPatients: 'Nimmt neue Patient*innen',
  wheelchairAccess: 'Rollstuhlgängig',
  openLate: 'Abends offen',
  bookableByStaffOnly: 'Nur über Mitarbeitende buchbar',
  freeCourses: 'Kostenlose Kurse',
  freeOfCharge: 'Kostenlos',
}

/** The languages the directory and the tandem forms offer, as ISO 639-1 codes. */
export const COMMUNITY_LANGUAGES = [
  'de',
  'en',
  'fr',
  'it',
  'uk',
  'ru',
  'ar',
  'fa',
  'ti',
  'tr',
  'sq',
  'so',
  'es',
  'pt',
  'ku',
  'ta',
] as const
export type CommunityLanguage = (typeof COMMUNITY_LANGUAGES)[number]

/** Each language named in itself — the same in every interface language. */
export const COMMUNITY_LANGUAGE_ENDONYMS: Record<CommunityLanguage, string> = {
  de: 'Deutsch',
  en: 'English',
  fr: 'Français',
  it: 'Italiano',
  uk: 'Українська',
  ru: 'Русский',
  ar: 'العربية',
  fa: 'فارسی / دری',
  ti: 'ትግርኛ',
  tr: 'Türkçe',
  sq: 'Shqip',
  so: 'Soomaali',
  es: 'Español',
  pt: 'Português',
  ku: 'Kurdî',
  ta: 'தமிழ்',
}

export function isCommunityLanguage(value: string): value is CommunityLanguage {
  return (COMMUNITY_LANGUAGES as readonly string[]).includes(value)
}
