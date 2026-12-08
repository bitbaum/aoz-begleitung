import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FilterBar, STAFF_FILTER_LABELS, filterBarLabels } from '../FilterBar'
import { listkitFilterBar, urlSpec } from '../filter-model'
import { de } from '@/lib/i18n/dictionaries/de'
import { tr } from '@/lib/i18n/dictionaries/tr'

const spec = urlSpec([
  { key: 'status', options: ['open', 'done'] },
  { key: 'a', options: ['1', '2'] },
  { key: 'b', options: ['1', '2'] },
  { key: 'c', options: ['1', '2'] },
])
const select = (key: string) => ({
  key,
  label: `Feld ${key}`,
  display: 'select' as const,
  anyLabel: 'Alle',
  options: [
    { value: '1', label: 'Eins' },
    { value: '2', label: 'Zwei' },
  ],
})

function view(params: Record<string, string>, controls = ['a']) {
  return listkitFilterBar({
    path: '/list',
    params,
    spec,
    search: { label: 'Suche', placeholder: 'Suchen…' },
    facets: [
      {
        key: 'status',
        label: 'Status',
        anyLabel: 'Alle',
        options: [
          { value: 'open', label: 'Offen', count: 4 },
          { value: 'done', label: 'Erledigt', count: 2 },
        ],
      },
      ...controls.map(select),
    ],
  })
}

describe('FilterBar', () => {
  it('is a named region with a GET form that works without JavaScript', () => {
    const { container } = render(
      <FilterBar labels={STAFF_FILTER_LABELS} view={view({ board: 'job' })} />,
    )
    expect(screen.getByRole('region', { name: 'Filter' })).toBeInTheDocument()
    const form = container.querySelector('form')!
    expect(form.getAttribute('method')).toBe('get')
    expect(form.getAttribute('action')).toBe('/list')
    // Params the bar does not own ride along as hidden fields.
    expect(container.querySelector('input[type=hidden][name=board]')).toHaveValue('job')
    expect(screen.getByRole('searchbox', { name: 'Suche' })).toHaveAttribute('name', 'q')
    expect(screen.getByRole('button', { name: STAFF_FILTER_LABELS.apply })).toHaveAttribute(
      'type',
      'submit',
    )
  })

  it('draws chips as a labelled group of links, the chosen one marked current, with counts', () => {
    render(<FilterBar labels={STAFF_FILTER_LABELS} view={view({ status: 'done' })} />)
    const group = screen.getByRole('group', { name: 'Status' })
    const links = within(group).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Alle', 'Offen4', 'Erledigt2'])
    expect(within(group).getByRole('link', { name: /Erledigt/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(within(group).getByRole('link', { name: /Offen/ })).not.toHaveAttribute('aria-current')
    // Every chip is a 44px target (the token class carries min-h-[44px]).
    for (const link of links) expect(link.className).toMatch(/filter-chip/)
  })

  it('lists every active filter as its own remove link, named for screen readers, plus clear-all', () => {
    render(
      <FilterBar
        labels={STAFF_FILTER_LABELS}
        view={view({ q: 'velo', status: 'open', a: '2' })}
        result="Treffer: 3"
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Treffer: 3')
    expect(
      screen.getByRole('link', { name: `${STAFF_FILTER_LABELS.remove}: Feld a: Zwei` }),
    ).toHaveAttribute('href', '/list?q=velo&status=open')
    expect(
      screen.getByRole('link', { name: `${STAFF_FILTER_LABELS.remove}: Suche: «velo»` }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: STAFF_FILTER_LABELS.clearAll })).toHaveAttribute(
      'href',
      '/list',
    )
  })

  it('shows no clear-all when nothing is narrowed', () => {
    render(<FilterBar labels={STAFF_FILTER_LABELS} view={view({})} />)
    expect(screen.queryByRole('link', { name: STAFF_FILTER_LABELS.clearAll })).toBeNull()
  })

  it('folds three or more form controls behind one disclosure that counts what is set', () => {
    const { container, rerender } = render(
      <FilterBar labels={STAFF_FILTER_LABELS} view={view({}, ['a', 'b'])} />,
    )
    expect(container.querySelector('details.filter-more')).toBeNull()
    rerender(<FilterBar labels={STAFF_FILTER_LABELS} view={view({ b: '1' }, ['a', 'b', 'c'])} />)
    const details = container.querySelector('details.filter-more')!
    expect(details).not.toBeNull()
    expect(details.querySelector('summary')).toHaveTextContent(`${STAFF_FILTER_LABELS.more} (1)`)
    // Something is set inside, so it opens: a reader must see what narrows the list.
    expect(details).toHaveAttribute('open')
  })

  it('speaks the reader’s language on the portal', () => {
    const t = (key: keyof typeof de) => tr[key] ?? de[key]
    render(<FilterBar labels={filterBarLabels(t)} view={view({ a: '1' })} />)
    expect(screen.getByRole('region', { name: tr['listFilter.region'] })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: tr['listFilter.clearAll'] })).toBeInTheDocument()
  })
})
