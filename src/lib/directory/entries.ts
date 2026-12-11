/**
 * Directory rules — pure, so each is tested on its own (B12).
 *
 *  - `parseDirectoryEntryInput` validates the staff form, including the
 *    per-kind attributes declared in config/directory.ts;
 *  - `filterDirectory` is the kind/language/"takes new patients" filter both
 *    the staff list and the portal page use;
 *  - `clientFactFromEntry` is what a client fact copies from a picked entry,
 *    so the free-text columns stay filled while both exist (expand → contract).
 */

import { z } from 'zod'
import {
  CLIENT_VISIBLE_KINDS,
  HEALTH_CONTACT_KINDS,
  LEGAL_CONTACT_KINDS,
  INSURANCE_KINDS,
  directoryKind,
  isCommunityLanguage,
  isDirectoryKind,
  type DirectoryKindId,
} from '@/lib/config/directory'

export interface DirectoryEntryRow {
  id: string
  kind: string
  name: string
  address: string | null
  town: string | null
  phone: string | null
  email: string | null
  website: string | null
  openingHours: string | null
  languages: string[]
  attributes: unknown
  active: boolean
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null))

const baseSchema = z.object({
  kind: z.string().refine(isDirectoryKind, { message: 'Unbekannte Art' }),
  name: z.string().trim().min(2, 'Bitte einen Namen angeben.').max(160),
  address: optionalText(200),
  town: optionalText(80),
  phone: optionalText(40),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .transform((value) => (value ? value.toLowerCase() : null))
    .refine((value) => value === null || z.email().safeParse(value).success, {
      message: 'Bitte eine gültige E-Mail-Adresse angeben.',
    }),
  website: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || /^https?:\/\//.test(value), {
      message: 'Die Webseite muss mit http:// oder https:// beginnen.',
    }),
  openingHours: optionalText(300),
  languages: z.array(z.string()).default([]),
  staffNote: optionalText(1000),
})

export type DirectoryEntryInput = z.output<typeof baseSchema> & {
  kind: DirectoryKindId
  attributes: Record<string, boolean>
}

export type ParseResult =
  { ok: true; value: DirectoryEntryInput } | { ok: false; fieldErrors: Record<string, string[]> }

/**
 * `raw.attributes` arrives as the list of ticked attribute names. Only the
 * names the kind declares survive; anything else is dropped, never stored.
 */
export function parseDirectoryEntryInput(raw: {
  kind: string
  name: string
  address?: string
  town?: string
  phone?: string
  email?: string
  website?: string
  openingHours?: string
  languages?: string[]
  staffNote?: string
  attributes?: string[]
}): ParseResult {
  const parsed = baseSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  const kind = parsed.data.kind as DirectoryKindId
  const declared = Object.keys(directoryKind(kind).attributes.shape)
  const ticked = new Set(raw.attributes ?? [])
  const attributes: Record<string, boolean> = {}
  for (const key of declared) {
    if (ticked.has(key)) attributes[key] = true
  }
  const checked = directoryKind(kind).attributes.safeParse(attributes)
  if (!checked.success) {
    return { ok: false, fieldErrors: { attributes: ['Ungültige Angaben'] } }
  }
  return {
    ok: true,
    value: {
      ...parsed.data,
      kind,
      languages: Array.from(new Set(parsed.data.languages.filter(isCommunityLanguage))),
      attributes,
    },
  }
}

/** Reads stored attributes defensively: a row written by an older kind list must not throw. */
export function entryAttributes(entry: Pick<DirectoryEntryRow, 'kind' | 'attributes'>) {
  if (!isDirectoryKind(entry.kind)) return {} as Record<string, boolean>
  const parsed = directoryKind(entry.kind).attributes.safeParse(entry.attributes ?? {})
  return (parsed.success ? parsed.data : {}) as Record<string, boolean>
}

export interface DirectoryFilter {
  kind?: string
  language?: string
  /** Only entries whose attributes say they take new patients. */
  newPatients?: boolean
  /** The portal: hide kinds that are not for clients, and retired entries. */
  audience: 'staff' | 'client'
}

export function filterDirectory<T extends DirectoryEntryRow>(
  entries: readonly T[],
  filter: DirectoryFilter,
): T[] {
  return entries.filter((entry) => {
    if (filter.audience === 'client') {
      if (!entry.active) return false
      if (!(CLIENT_VISIBLE_KINDS as readonly string[]).includes(entry.kind)) return false
    }
    if (filter.kind && entry.kind !== filter.kind) return false
    if (filter.language && !entry.languages.includes(filter.language)) return false
    if (filter.newPatients && entryAttributes(entry).takesNewPatients !== true) return false
    return true
  })
}

export type ClientFactKindForDirectory = 'HEALTH_CONTACT' | 'INSURANCE' | 'LEGAL_CONTACT'

/** May this entry back this client fact? A dentist is not an insurer. */
export function entryFitsFact(
  entry: Pick<DirectoryEntryRow, 'kind' | 'active'>,
  fact: ClientFactKindForDirectory,
): boolean {
  if (!entry.active) return false
  const kinds =
    fact === 'INSURANCE'
      ? INSURANCE_KINDS
      : fact === 'LEGAL_CONTACT'
        ? LEGAL_CONTACT_KINDS
        : HEALTH_CONTACT_KINDS
  return (kinds as readonly string[]).includes(entry.kind)
}

/**
 * The free-text values a client fact takes from a picked entry. The client's
 * own `note` and `policyNumber` are theirs and never overwritten.
 */
export function clientFactFromEntry(
  entry: DirectoryEntryRow,
  professionLabel: string,
): {
  name: string
  insurerName: string
  profession: string
  phone: string | null
  address: string | null
} {
  const address = [entry.address, entry.town].filter(Boolean).join(', ') || null
  return {
    name: entry.name,
    insurerName: entry.name,
    profession: professionLabel,
    phone: entry.phone,
    address,
  }
}
