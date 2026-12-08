/**
 * The Klient*innen list's filters as a FilterBar view.
 *
 * This list does NOT use listkit's codec, on purpose: `config/client-filters.ts`
 * is also the SQL (`where`), the per-viewer defaults ("Meine" for someone with
 * a caseload) and the shape a saved group stores, and its links are encoded
 * relative to those defaults. So the page keeps its codec and its URLs, and
 * this adapter only translates the state into what the shared bar draws —
 * the same bar, the same look and behaviour as every other list.
 */

import {
  activeClientFilterCount,
  clientFilter,
  clientFiltersFor,
  encodeClientFilters,
  encodedClientFilterValue,
  type ClientFilterOptionSources,
  type ClientFilterState,
} from '@/lib/config/client-filters'
import { CLIENT_FILTER_LABELS as L } from '@/lib/constants/labels/residents'
import type {
  ActiveFilterView,
  FilterBarView,
  FilterFacetView,
} from '@/components/lists/filter-model'

export interface ClientFilterViewInput {
  filters: ClientFilterState
  defaults: ClientFilterState
  optionSources: ClientFilterOptionSources
  /** The text search on `?q=`. */
  q: string
  searchPlaceholder: string
  /** `{ layout: 'list' }` or `{}` — carried, never a filter. */
  layoutExtra: Record<string, string>
  /** Row count per `stand` value, for the chips. */
  standCounts: Record<string, number>
  /** The page's own encoder: a state (+ extra params) as a /residents URL. */
  hrefFor: (state: ClientFilterState, extra?: Record<string, string>) => string
}

export function clientFilterBarView(input: ClientFilterViewInput): FilterBarView {
  const { filters, defaults, optionSources, q, layoutExtra, hrefFor } = input
  const values = filters as Record<string, unknown>
  const defaultValues = defaults as Record<string, unknown>
  const standDef = clientFilter('stand')
  const stand = (filters.stand ?? 'active') as string

  const standFacet: FilterFacetView = {
    key: standDef.param,
    label: standDef.label,
    display: 'chips',
    options: standDef.options(optionSources).map((option) => ({
      value: option.value,
      label: option.label,
      count: input.standCounts[option.value],
      selected: stand === option.value,
      href: hrefFor(
        { ...filters, stand: option.value as typeof filters.stand },
        {
          ...layoutExtra,
          q,
        },
      ),
    })),
  }

  const active: ActiveFilterView[] = []
  if (q) {
    active.push({ key: 'q', label: `Suche: «${q}»`, removeHref: hrefFor(filters, layoutExtra) })
  }

  const controls: FilterFacetView[] = clientFiltersFor('bar').map((def) => {
    const options = def.options(optionSources)
    const value = encodedClientFilterValue(def, filters)
    const selectedValues = Array.isArray(value) ? value : value === null ? [] : [value]
    const neutral = def.neutral === undefined ? null : String(def.neutral)

    const differs =
      activeClientFilterCount(
        { [def.id]: values[def.id] } as ClientFilterState,
        { [def.id]: defaultValues[def.id] } as ClientFilterState,
      ) > 0
    if (differs) {
      const labels = selectedValues.map(
        (v) => options.find((o) => o.value === v)?.label ?? (def.kind === 'toggle' ? '' : v),
      )
      active.push({
        key: def.param,
        label:
          def.kind === 'toggle'
            ? (options[0]?.label ?? def.label)
            : `${def.label}: ${labels.join(', ')}`,
        removeHref: hrefFor({ ...filters, [def.id]: defaultValues[def.id] } as ClientFilterState, {
          ...layoutExtra,
          q,
        }),
      })
    }

    if (def.kind === 'toggle') {
      return {
        key: def.param,
        label: def.label,
        display: 'toggle',
        options: [{ value: '1', label: options[0]?.label ?? def.label, selected: value === '1' }],
      }
    }
    if (def.kind === 'multiselect') {
      return {
        key: def.param,
        label: def.label,
        display: 'checks',
        options: options.map((o) => ({ ...o, selected: selectedValues.includes(o.value) })),
      }
    }
    return {
      key: def.param,
      label: def.label,
      display: 'select',
      any: { label: L.any, value: neutral ?? '', selected: value === null || value === neutral },
      options: options.map((o) => ({ ...o, selected: value === o.value })),
    }
  })

  // The GET form carries the stand chip's value and the layout; the controls
  // and the search box are its own fields. A saved group is not carried:
  // changing a filter leaves the group.
  const hidden: [string, string][] = []
  const standParam = encodeClientFilters({ stand: filters.stand }, defaults).get(standDef.param)
  if (standParam) hidden.push([standDef.param, standParam])
  for (const [key, value] of Object.entries(layoutExtra)) if (value) hidden.push([key, value])

  return {
    action: '/residents',
    hidden,
    search: { name: 'q', value: q, label: 'Suche', placeholder: input.searchPlaceholder },
    facets: [standFacet, ...controls],
    active,
    clearHref:
      active.length > 0
        ? hrefFor({ ...defaults, stand: filters.stand } as ClientFilterState, layoutExtra)
        : null,
  }
}
