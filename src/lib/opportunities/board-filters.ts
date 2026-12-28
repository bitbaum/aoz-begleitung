/**
 * The client's board filters — kind, programme, town, German level, hours —
 * as a listkit query: one parse, one write, the same URL rules as every list
 * in the fleet (copy the params you were given, an empty selection filters
 * nothing, values outside the options are dropped).
 *
 * Text search stays on `board-search.ts` (searchkit: typos and German
 * spellings across the translated and original text); listkit decides the
 * facets. The reader's permit is not a facet: it comes from «Meine Unterlagen»
 * and changes what each card SAYS.
 *
 * Unstated is never filtered out. A listing that names no German level or no
 * hours stays on the board under every limit — "not stated" is not "too
 * much", the same rule as unstated seats.
 */

import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import {
  applyQuery,
  facetCounts,
  isNarrowed,
  parseQuery,
  type ListQuery,
  type ListSpec,
  type ParamsLike,
} from '@bitbaum/listkit'
import { OPPORTUNITY_KINDS } from '@/lib/config/opportunities'
import { CEFR_LEVELS } from '@/lib/config/learning'
import { PROGRAMMES } from '@/lib/config/programmes'

/** The fields of an open listing the filters read. */
export interface FilterableListing {
  kind: string
  programme?: string | null
  location: string | null
  germanLevel: string | null
  hoursPerWeek: number | null
}

/** The limits a reader can pick for hours per week. */
export const HOURS_LIMITS = ['4', '8', '12', '20', '30', '42'] as const

/**
 * Scales for the two "at most" filters, HARDEST first, so listkit's ordinal
 * "this or later" reads as "this or less". `NONE` (nothing stated) is last,
 * which keeps unstated listings under every limit.
 */
const GERMAN_SCALE = [...[...CEFR_LEVELS].reverse(), 'NONE'] as const
const HOURS_SCALE = ['MORE', ...[...HOURS_LIMITS].reverse(), 'NONE'] as const

/** The smallest limit a listing's hours fit under, as a scale value. */
export function hoursBucket(hours: number | null): string {
  if (hours === null || hours === undefined) return 'NONE'
  return HOURS_LIMITS.find((limit) => hours <= Number(limit)) ?? 'MORE'
}

/**
 * The town a free-text location names: the part before a comma, without a
 * postcode («8005 Zürich, Langstrasse 1» → «Zürich»). Good enough to group a
 * board by; the card still shows the full location.
 */
export function townOf(location: string | null | undefined): string | null {
  if (!location) return null
  const parts = location.split(',').map((part) => part.trim())
  const withPostcode = parts.find((part) => /^\d{4}\s+\S/.test(part))
  const town = (withPostcode ?? parts[0]).replace(/^\d{4}\s+/, '').trim()
  return town || null
}

/** Built per request: the towns are the ones actually on the board. */
export function boardFilterSpec(towns: readonly string[]): ListSpec<FilterableListing> {
  return {
    facets: [
      { key: 'kind', kind: 'one', value: (row) => row.kind, options: OPPORTUNITY_KINDS },
      { key: 'prog', kind: 'one', value: (row) => row.programme ?? null, options: PROGRAMMES },
      { key: 'town', kind: 'one', value: (row) => townOf(row.location), options: towns },
      {
        key: 'de',
        kind: 'ordinal',
        value: (row) => row.germanLevel ?? 'NONE',
        scale: GERMAN_SCALE,
        options: CEFR_LEVELS,
      },
      {
        key: 'hours',
        kind: 'ordinal',
        value: (row) => hoursBucket(row.hoursPerWeek),
        scale: HOURS_SCALE,
        options: HOURS_LIMITS,
      },
    ],
    sorts: [{ key: 'board', by: [] }],
    defaultSort: 'board',
    // The board is short; it is never paged.
    defaultPageSize: 500,
  }
}

export function townsOn(listings: readonly FilterableListing[]): string[] {
  return [...new Set(listings.map((row) => townOf(row.location)).filter(Boolean) as string[])].sort(
    (a, b) => a.localeCompare(b, STAFF_LANGUAGE),
  )
}

export interface BoardFilterResult<T> {
  query: ListQuery
  rows: T[]
  /** facet → option → how many listings it would show with that facet lifted. */
  counts: Record<string, Record<string, number>>
  narrowed: boolean
}

/** Narrow the open board by the URL's facets. Order is kept as given. */
export function filterBoard<T extends FilterableListing>(
  listings: readonly T[],
  params: ParamsLike,
): BoardFilterResult<T> & { spec: ListSpec<FilterableListing> } {
  const spec = boardFilterSpec(townsOn(listings))
  const query = parseQuery(params, spec, { maxPageSize: 500 })
  // listkit's in-memory engine; `q` is handled by searchkit, so it is not
  // passed to listkit (the spec has no search).
  const { rows } = applyQuery(listings, spec as ListSpec<T>, { ...query, q: '' })
  const counts = facetCounts(listings, spec as ListSpec<T>, { ...query, q: '' })
  return {
    spec,
    query,
    rows: rows as T[],
    counts,
    narrowed: isNarrowed({ ...query, q: '' }),
  }
}
