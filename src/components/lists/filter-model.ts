/**
 * The FilterBar's view model, and the adapter that builds one from a listkit
 * spec. Pure: no React, no request, so every rule below is a unit test.
 *
 * Two layers on purpose:
 *
 *  - `FilterBarView` is what the bar draws — every href already written, every
 *    selected flag already decided. A list whose URL codec is NOT listkit (the
 *    Klient*innen list keeps `config/client-filters.ts`, whose params also
 *    drive SQL and saved groups) builds this shape itself and still gets the
 *    same bar.
 *  - `listkitFilterBar()` builds it from a `ListSpec` + the request params,
 *    with listkit's own codec: params the bar does not own are copied, never
 *    rebuilt; `page` is dropped when the result set changes; a value outside a
 *    facet's options never reaches a link.
 *
 * @see ./FilterBar.tsx for the markup and the upstream plan.
 */

import {
  parseQuery,
  writeQuery,
  PAGE_KEY,
  TEXT_KEY,
  type FacetKind,
  type ListQuery,
  type ListSpec,
  type ParamsLike,
} from '@bitbaum/listkit'

/**
 * A spec for a list the DATABASE narrows: the facets exist for the URL codec
 * only (which params, which values are allowed), so no row accessor is needed.
 * In-memory lists keep their real spec with `value` functions.
 */
export function urlSpec(
  facets: readonly { key: string; kind?: FacetKind; options?: readonly string[] }[],
): ListSpec<unknown> {
  return {
    facets: facets.map((f) => ({
      key: f.key,
      kind: f.kind ?? 'one',
      options: f.options,
      value: () => null,
    })),
    sorts: [{ key: 'default', by: [] }],
    defaultSort: 'default',
    defaultPageSize: 500,
  }
}

/** The one value a `one` facet holds after parsing, or undefined. */
export function chosen(query: ListQuery, key: string): string | undefined {
  return query.facets[key]?.[0]
}

/**
 * How a facet is drawn.
 *  - `chips`  links, one tap each — the default for a short `one`/`flag` set
 *  - `select` a native select inside the GET form — long or open-ended sets
 *  - `checks` checkboxes in a disclosure — `many`
 *  - `toggle` one checkbox — a `flag` that belongs with the other form controls
 */
export type FilterDisplay = 'chips' | 'select' | 'checks' | 'toggle'

export interface FilterOptionView {
  value: string
  label: string
  /** How many rows this option would show (facet counts, listkit-style). */
  count?: number
  selected: boolean
  /** Chips only: the link that selects (or, for `many`/`flag`, toggles) it. */
  href?: string
}

export interface FilterFacetView {
  /** URL parameter name. */
  key: string
  label: string
  display: FilterDisplay
  options: FilterOptionView[]
  /**
   * The "no restriction" choice: the first chip, or the select's empty option.
   * Absent when the facet always has a value in force (see `implicit`).
   */
  any?: { label: string; value: string; selected: boolean; href?: string; count?: number }
}

export interface ActiveFilterView {
  key: string
  /** "Status: Offen" — what the reader chose, said in full. */
  label: string
  removeHref: string
}

export interface FilterBarView {
  /** The list's own path: the GET form posts here, without JavaScript. */
  action: string
  /** Params the form must carry but draws no control for. */
  hidden: [string, string][]
  search?: {
    name: string
    value: string
    label: string
    placeholder?: string
    maxLength?: number
  }
  facets: FilterFacetView[]
  active: ActiveFilterView[]
  /** Null when nothing is narrowed: there is nothing to clear. */
  clearHref: string | null
}

// ── the listkit adapter ─────────────────────────────────────────────────────

export interface FacetOptionInput {
  value: string
  label: string
  count?: number
}

export interface FacetInput {
  /** Must name a facet of the spec. */
  key: string
  label: string
  options: readonly FacetOptionInput[]
  /** Default: `chips` for `one`/`ordinal`/`flag`, `checks` for `many`. */
  display?: FilterDisplay
  /** Label of the "no restriction" choice. Required unless `implicit` is set. */
  anyLabel?: string
  /**
   * The option in force when the URL names none — the incidents list shows
   * open incidents by default and spells "all" out as `?status=all`. Choosing
   * it clears the param, so the default view keeps its short URL, and it is
   * not listed as an active filter: it is the list, not a narrowing of it.
   */
  implicit?: string
}

export interface ListkitFilterBarInput<T> {
  path: string
  params: ParamsLike
  spec: ListSpec<T>
  facets: readonly FacetInput[]
  /** Free text on `?q=`. */
  search?: { label: string; placeholder?: string; maxLength?: number }
  /**
   * One-shot params that must not survive any filter change: an outcome
   * banner from the last action, say. `page` is always handled by listkit.
   */
  drop?: readonly string[]
  /** A query already parsed by the page, so both read the same one. */
  query?: ListQuery
}

/** Params as an ordered list of pairs, with `drop` and `page` removed. */
function baseParams(params: ParamsLike, drop: readonly string[]): URLSearchParams {
  const out =
    params instanceof URLSearchParams
      ? new URLSearchParams(params)
      : new URLSearchParams(
          Object.entries(params).flatMap(([key, value]) =>
            value === undefined
              ? []
              : (Array.isArray(value) ? value : [value]).map(
                  (v) => [key, String(v)] as [string, string],
                ),
          ),
        )
  for (const key of drop) out.delete(key)
  return out
}

function hrefOf(path: string, params: URLSearchParams): string {
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

/**
 * Parse once with a page-size ceiling the spec itself can reach: a board that
 * defaults to 500 rows, parsed under listkit's default ceiling of 200, would
 * read as "the reader chose 200" and write `size=200` into every link.
 */
export function parseListQuery<T>(params: ParamsLike, spec: ListSpec<T>): ListQuery {
  return parseQuery(params, spec, { maxPageSize: Math.max(200, spec.defaultPageSize ?? 25) })
}

export function listkitFilterBar<T>(input: ListkitFilterBarInput<T>): FilterBarView {
  const { path, spec, facets, search } = input
  const base = baseParams(input.params, input.drop ?? [])
  const query = input.query ?? parseListQuery(base, spec)
  const specFacet = new Map(spec.facets.map((f) => [f.key, f]))

  const link = (next: ListQuery) => {
    const written = writeQuery(base, { ...next, page: 1 }, spec, query)
    written.delete(PAGE_KEY)
    return hrefOf(path, written)
  }
  const withFacet = (key: string, values: string[]): ListQuery => ({
    ...query,
    facets: { ...query.facets, [key]: values },
  })

  const views: FilterFacetView[] = facets.map((facet) => {
    const def = specFacet.get(facet.key)
    if (!def) throw new Error(`FilterBar: facet "${facet.key}" is not in the list's spec`)
    const many = def.kind === 'many'
    const flag = def.kind === 'flag'
    const display: FilterDisplay = facet.display ?? (many ? 'checks' : 'chips')
    const chosen = query.facets[facet.key] ?? []
    const inForce = chosen.length > 0 ? chosen : facet.implicit ? [facet.implicit] : []

    const options = facet.options.map((option): FilterOptionView => {
      const selected = inForce.includes(option.value)
      let nextValues: string[]
      if (flag) nextValues = selected ? [] : [option.value]
      else if (many)
        nextValues = selected ? chosen.filter((v) => v !== option.value) : [...chosen, option.value]
      else nextValues = option.value === facet.implicit ? [] : [option.value]
      return {
        value: option.value,
        label: option.label,
        count: option.count,
        selected,
        href: display === 'chips' ? link(withFacet(facet.key, nextValues)) : undefined,
      }
    })

    const view: FilterFacetView = { key: facet.key, label: facet.label, display, options }
    if (!facet.implicit && facet.anyLabel !== undefined) {
      view.any = {
        label: facet.anyLabel,
        value: '',
        selected: chosen.length === 0,
        href: display === 'chips' ? link(withFacet(facet.key, [])) : undefined,
      }
    }
    return view
  })

  // What the reader narrowed, one removable entry per value.
  const active: ActiveFilterView[] = []
  if (search && query.q) {
    active.push({
      key: TEXT_KEY,
      label: `${search.label}: «${query.q}»`,
      removeHref: link({ ...query, q: '' }),
    })
  }
  for (const facet of facets) {
    const chosen = query.facets[facet.key] ?? []
    for (const value of chosen) {
      if (value === facet.implicit) continue
      const option = facet.options.find((o) => o.value === value)
      const flag = specFacet.get(facet.key)?.kind === 'flag'
      active.push({
        key: facet.key,
        label: flag ? (option?.label ?? facet.label) : `${facet.label}: ${option?.label ?? value}`,
        removeHref: link(
          withFacet(
            facet.key,
            chosen.filter((v) => v !== value),
          ),
        ),
      })
    }
  }

  // Clearing keeps what the bar does not own: a search drawn elsewhere, the
  // sort, params of other features. The implicit default comes back by itself.
  const cleared: ListQuery = { ...query, q: search ? '' : query.q, facets: {} }

  // The GET form carries everything it does not draw a control for: chip
  // facets (links, not fields), params of other features, the reader's sort.
  const hidden = new URLSearchParams(base)
  hidden.delete(PAGE_KEY)
  if (search) hidden.delete(TEXT_KEY)
  for (const view of views) if (view.display !== 'chips') hidden.delete(view.key)

  return {
    action: path,
    hidden: [...hidden.entries()],
    search: search ? { name: TEXT_KEY, value: query.q, ...search } : undefined,
    facets: views,
    active,
    clearHref: active.length > 0 ? link(cleared) : null,
  }
}

/** How many filters are in force among the bar's form controls (not chips). */
export function activeControlCount(view: FilterBarView): number {
  const controls = new Set(view.facets.filter((f) => f.display !== 'chips').map((f) => f.key))
  return view.active.filter((a) => controls.has(a.key)).length
}
