/**
 * THE filter bar. Every filtered list in AOZ — portal and staff — draws its
 * search box, facet chips and selects, active-filter summary and result count
 * with this, and `src/app/__tests__/one-filter-bar.test.ts` fails when a page
 * draws its own.
 *
 * Why one: on 2026-12-08 the app had fourteen filtered lists and seven ways of
 * drawing a filter — brand-tinted chip links, grey pills, underline tabs, a
 * select grid behind a <details>, a client-side bar that navigated on every
 * change, bare GET forms with no clear link, and an `X` chip with an English
 * aria-label. Each had fixed a different thing (44px targets, scrolling on a
 * phone, working without JavaScript) and none had all of them.
 *
 * What it guarantees, everywhere:
 *  - It is a SERVER component and needs no JavaScript: chips are links, the
 *    other controls sit in a plain GET form with an Apply button, so a
 *    filtered list is a URL that can be shared, bookmarked and gone back to.
 *    Nothing navigates on `change` — moving through a select with the arrow
 *    keys must not reload the page under the reader (WCAG 3.2.2).
 *  - Every target is at least 44px; a chip row scrolls sideways on a phone
 *    instead of wrapping into a wall; further chip rows, and two or more form
 *    controls, fold behind one "More filters (n)" disclosure: the list is the page, not the form.
 *  - Each chip row is a labelled group; the selected chip says so with
 *    `aria-current`; every active filter can be removed on its own, by a link
 *    whose accessible name says which filter it removes; the result count is
 *    a live status so a screen reader hears what a change did.
 *  - Tokens only (globals.css). No literal colour, no arbitrary value.
 *
 * Text: the bar owns no words. Staff pages pass German constants, portal
 * pages pass the reader's language via `filterBarLabels(t)`.
 *
 * ── Shaped to move upstream as `@bitbaum/listkit/react` ────────────────────
 * listkit owns filter STATE and deliberately ships no markup; this is the
 * markup half, kept to the same contract so it can be lifted out:
 *   - the view model (`filter-model.ts`) depends on listkit alone, and the
 *     component on React + `next/link` + one icon;
 *   - all words arrive as props, all styling as semantic classes.
 * What moving it would take: (1) replace `next/link` with a `linkComponent`
 * prop (default `<a>`); (2) replace the AOZ classes (`input`, `btn-outline`,
 * `filter-chip*`, `filter-active`, `scroll-fade`, `card`) with a `classes` map plus an
 * optional stylesheet of `--listkit-*` custom properties, the way chatkit
 * ships `styles.css`; (3) ship `listkitFilterBar` beside `writeQuery` as
 * `@bitbaum/listkit/view` with its tests; (4) a second adopter that is not
 * AOZ, because listkit's README records that a shared renderer with one
 * consumer shipped its defects to the next one unfixable. Until then it lives
 * here and is the one place AOZ changes a filter's look or behaviour.
 */

import type { ReactNode } from 'react'
import Link from '@/components/ui/Link'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { createTranslator, type MessageKey } from '@/lib/i18n'
import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { activeControlCount, type FilterBarView, type FilterFacetView } from './filter-model'

export interface FilterBarLabels {
  /** Names the whole region for assistive tech ("Filter"). */
  region: string
  /** The search button. */
  search: string
  /** Submits the form controls. */
  apply: string
  /** Clears every filter. */
  clearAll: string
  /** Prefix of each remove link's accessible name: "Filter entfernen: Status: Offen". */
  remove: string
  /** The phone disclosure around the form controls. */
  more: string
  /** "Treffer" — the page writes `${results}: ${n}` into `result`. */
  results: string
}

/** The portal's words for the bar, in the reader's language. */
export function filterBarLabels(t: (key: MessageKey) => string): FilterBarLabels {
  return {
    region: t('listFilter.region'),
    search: t('listFilter.search'),
    apply: t('listFilter.apply'),
    clearAll: t('listFilter.clearAll'),
    remove: t('listFilter.remove'),
    more: t('listFilter.more'),
    results: t('listFilter.results'),
  }
}

/**
 * The staff side's words. Read from the clients' dictionary rather than
 * restated, so the staff and portal bars cannot word the same button twice.
 */
export const STAFF_FILTER_LABELS: FilterBarLabels = filterBarLabels(
  createTranslator(STAFF_LANGUAGE),
)

export interface FilterBarProps {
  view: FilterBarView
  labels: FilterBarLabels
  /** "12 Angebote" — already counted and worded by the page. */
  result?: ReactNode
  /** Controls that act on the filter, e.g. "save as group". Rendered after the summary. */
  children?: ReactNode
  /** Unique per page when a page has two bars. */
  id?: string
  className?: string
}

function Count({ n, on }: { n: number | undefined; on: boolean }) {
  if (n === undefined) return null
  return <span className={`numeric text-xs ${on ? 'opacity-80' : 'text-ui-muted'}`}>{n}</span>
}

function ChipRow({ facet, id }: { facet: FilterFacetView; id: string }) {
  const labelId = `${id}-${facet.key}-label`
  const soloSwitch = !facet.any && facet.options.length === 1
  const chips = [
    ...(facet.any ? [{ ...facet.any, key: '' }] : []),
    ...facet.options.map((o) => ({ ...o, key: o.value })),
  ]
  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 items-center gap-2">
      {/* A lone switch ("Nur gratis") says what it is on the chip itself. */}
      <span id={labelId} className={soloSwitch ? 'sr-only' : 'shrink-0 text-xs text-ui-muted'}>
        {facet.label}
      </span>
      <ul className="scroll-fade -mx-1 flex min-w-0 gap-2 px-1 py-0.5">
        {chips.map((chip) => (
          <li key={chip.key || '__any'} className="shrink-0">
            <Link
              href={chip.href ?? '#'}
              aria-current={chip.selected ? 'true' : undefined}
              className={chip.selected ? 'filter-chip-on' : 'filter-chip'}
              scroll={false}
            >
              {chip.label}
              <Count n={chip.count} on={chip.selected} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Control({ facet, id }: { facet: FilterFacetView; id: string }) {
  const fieldId = `${id}-${facet.key}`
  if (facet.display === 'select') {
    const current = facet.options.find((o) => o.selected)?.value ?? facet.any?.value ?? ''
    return (
      <label htmlFor={fieldId} className="block min-w-0 space-y-1">
        <span className="label mb-0">{facet.label}</span>
        <select id={fieldId} name={facet.key} defaultValue={current} className="input">
          {facet.any ? <option value={facet.any.value}>{facet.any.label}</option> : null}
          {facet.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.count === undefined ? o.label : `${o.label} (${o.count})`}
            </option>
          ))}
        </select>
      </label>
    )
  }
  if (facet.display === 'toggle') {
    const option = facet.options[0]
    if (!option) return null
    return (
      <label className="input flex cursor-pointer items-center gap-3 self-end">
        <input
          type="checkbox"
          name={facet.key}
          value={option.value}
          defaultChecked={option.selected}
          className="h-4 w-4"
        />
        <span className="text-sm">{option.label}</span>
      </label>
    )
  }
  // checks: several values of one facet; repeated params, which listkit reads.
  const n = facet.options.filter((o) => o.selected).length
  return (
    <fieldset className="min-w-0 space-y-1">
      <legend className="label mb-1">
        {facet.label}
        {n > 0 ? <span className="numeric"> ({n})</span> : null}
      </legend>
      <div className="flex flex-wrap gap-x-4">
        {facet.options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-ui-text"
          >
            <input
              type="checkbox"
              name={facet.key}
              value={o.value}
              defaultChecked={o.selected}
              className="h-4 w-4"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Chip rows shown at once; every further one waits behind «Weitere Filter». */
const MAX_CHIP_ROWS = 1

export function FilterBar({
  view,
  labels,
  result,
  children,
  id = 'filters',
  className = '',
}: FilterBarProps) {
  const allChips = view.facets.filter((f) => f.display === 'chips')
  const controls = view.facets.filter((f) => f.display !== 'chips')
  // One row of chips is a menu, four are a wall: the rest fold with the controls.
  const chips = allChips.slice(0, MAX_CHIP_ROWS)
  const moreChips = allChips.slice(MAX_CHIP_ROWS)
  const fold = controls.length >= 2 || moreChips.length > 0
  const foldedChips = moreChips.reduce(
    (n, facet) => n + facet.options.filter((option) => option.selected).length,
    0,
  )
  const inForce = activeControlCount(view) + foldedChips

  const controlGrid = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {controls.map((facet) => (
        <Control key={facet.key} facet={facet} id={id} />
      ))}
      <div className="flex items-end">
        <button type="submit" className="btn-outline w-full sm:w-auto">
          {labels.apply}
        </button>
      </div>
    </div>
  )

  return (
    <section aria-label={labels.region} className={`space-y-3 ${className}`} data-filter-bar>
      <form method="get" action={view.action} className="space-y-3">
        {view.hidden.map(([key, value], i) => (
          <input key={`${key}-${i}`} type="hidden" name={key} value={value} />
        ))}

        {view.search ? (
          <div role="search" className="flex gap-2">
            <label htmlFor={`${id}-q`} className="sr-only">
              {view.search.label}
            </label>
            <input
              id={`${id}-q`}
              type="search"
              name={view.search.name}
              defaultValue={view.search.value}
              placeholder={view.search.placeholder}
              maxLength={view.search.maxLength}
              autoComplete="off"
              className="input min-w-0 flex-1"
            />
            <button type="submit" className="btn-outline shrink-0" aria-label={labels.search}>
              <Search className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{labels.search}</span>
            </button>
          </div>
        ) : null}

        {chips.map((facet) => (
          <ChipRow key={facet.key} facet={facet} id={id} />
        ))}

        {controls.length === 0 && moreChips.length === 0 ? null : fold ? (
          <details open={inForce > 0 ? true : undefined}>
            <summary className="btn-ghost list-none px-3 [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              {labels.more}
              {inForce > 0 ? <span className="numeric"> ({inForce})</span> : null}
            </summary>
            <div className="card mt-2 space-y-3">
              {moreChips.map((facet) => (
                <ChipRow key={facet.key} facet={facet} id={id} />
              ))}
              {controls.length > 0 ? controlGrid : null}
            </div>
          </details>
        ) : (
          controlGrid
        )}
      </form>

      {result || view.active.length > 0 || children ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {result ? (
            <p role="status" className="text-ui-muted">
              {result}
            </p>
          ) : null}
          {view.active.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {view.active.map((filter) => (
                <li key={`${filter.key}:${filter.label}`}>
                  <Link
                    href={filter.removeHref}
                    aria-label={`${labels.remove}: ${filter.label}`}
                    className="filter-active"
                    scroll={false}
                  >
                    {filter.label}
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {view.clearHref ? (
            <Link href={view.clearHref} className="btn-ghost" scroll={false}>
              {labels.clearAll}
            </Link>
          ) : null}
          {children}
        </div>
      ) : null}
    </section>
  )
}
