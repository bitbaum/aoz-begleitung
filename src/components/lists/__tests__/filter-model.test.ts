import { describe, expect, it } from 'vitest'
import { activeControlCount, listkitFilterBar, parseListQuery, urlSpec } from '../filter-model'

const spec = urlSpec([
  { key: 'status', options: ['open', 'all', 'done'] },
  { key: 'kind', options: ['a', 'b'] },
  { key: 'tags', kind: 'many', options: ['x', 'y', 'z'] },
  { key: 'free', kind: 'flag' },
])

const facets = [
  {
    key: 'status',
    label: 'Status',
    implicit: 'open',
    options: [
      { value: 'open', label: 'Offen', count: 3 },
      { value: 'done', label: 'Erledigt' },
      { value: 'all', label: 'Alle' },
    ],
  },
  {
    key: 'kind',
    label: 'Art',
    anyLabel: 'Alle Arten',
    display: 'select' as const,
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ],
  },
  {
    key: 'tags',
    label: 'Tags',
    options: [
      { value: 'x', label: 'X' },
      { value: 'y', label: 'Y' },
      { value: 'z', label: 'Z' },
    ],
  },
  {
    key: 'free',
    label: 'Gratis',
    options: [{ value: '1', label: 'Nur gratis' }],
    display: 'chips' as const,
  },
]

function bar(params: Record<string, string>) {
  return listkitFilterBar({
    path: '/list',
    params,
    spec,
    facets,
    search: { label: 'Suche' },
    drop: ['ok'],
  })
}

describe('listkitFilterBar', () => {
  it('copies params it does not own into every link and the form', () => {
    const view = bar({ board: 'job', status: 'done' })
    const kindA = view.facets.find((f) => f.key === 'status')!.options[2]
    expect(kindA.href).toBe('/list?board=job&status=all')
    expect(view.hidden).toContainEqual(['board', 'job'])
    expect(view.clearHref).toBe('/list?board=job')
  })

  it('drops one-shot banners and page from every link', () => {
    const view = bar({ ok: 'saved', page: '3', status: 'done' })
    for (const option of view.facets[0].options) {
      expect(option.href).not.toMatch(/ok=|page=/)
    }
    expect(view.hidden.map(([k]) => k)).not.toContain('ok')
    expect(view.hidden.map(([k]) => k)).not.toContain('page')
  })

  it('treats the implicit option as selected when the URL names none, and choosing it clears the param', () => {
    const view = bar({})
    const status = view.facets[0]
    expect(status.any).toBeUndefined()
    expect(status.options.find((o) => o.value === 'open')!.selected).toBe(true)
    expect(bar({ status: 'done' }).facets[0].options[0].href).toBe('/list')
    // The default view is not a narrowing: nothing to clear, nothing listed.
    expect(view.active).toEqual([])
    expect(view.clearHref).toBeNull()
  })

  it('keeps old explicit links working: ?status=open reads like the default', () => {
    expect(bar({ status: 'open' }).active).toEqual([])
  })

  it('drops values outside the options instead of drawing them', () => {
    const view = bar({ kind: 'nope', status: 'DROP TABLE' })
    expect(view.active).toEqual([])
    expect(view.facets[1].any!.selected).toBe(true)
  })

  it('toggles a value inside a many-facet and lists each one removably', () => {
    const view = listkitFilterBar({
      path: '/list',
      params: { tags: 'x,y' },
      spec,
      facets: [{ ...facets[2], display: 'chips' }],
    })
    const [x, , z] = view.facets[0].options
    expect(x.selected).toBe(true)
    expect(x.href).toBe('/list?tags=y')
    expect(z.href).toBe('/list?tags=x%2Cy%2Cz')
    expect(view.active.map((a) => a.removeHref)).toEqual(['/list?tags=y', '/list?tags=x'])
  })

  it('toggles a flag chip on and off', () => {
    expect(bar({}).facets[3].options[0].href).toBe('/list?free=1')
    expect(bar({ free: '1' }).facets[3].options[0].href).toBe('/list')
    expect(bar({ free: '1' }).active.map((a) => a.label)).toEqual(['Nur gratis'])
  })

  it('names search and facets in the active summary, each removable on its own', () => {
    const view = bar({ q: 'velo', kind: 'b', status: 'done' })
    expect(view.active.map((a) => a.label)).toEqual(['Suche: «velo»', 'Status: Erledigt', 'Art: B'])
    expect(view.active[0].removeHref).toBe('/list?kind=b&status=done')
    expect(view.clearHref).toBe('/list')
    expect(view.search?.value).toBe('velo')
    // Search and select controls are fields, not hidden carries.
    expect(view.hidden.map(([k]) => k)).toEqual(['status'])
    expect(activeControlCount(view)).toBe(1)
  })

  it('refuses a facet the spec does not know, so a typo cannot render a dead control', () => {
    expect(() =>
      listkitFilterBar({
        path: '/l',
        params: {},
        spec,
        facets: [{ key: 'nope', label: 'x', options: [] }],
      }),
    ).toThrow(/not in the list's spec/)
  })

  it('never writes a page size the reader did not choose', () => {
    const big = { ...spec, defaultPageSize: 500 }
    expect(parseListQuery({}, big).pageSize).toBe(500)
  })
})
