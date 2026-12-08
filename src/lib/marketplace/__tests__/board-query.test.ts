/** Finding things: listkit filters in the URL, searchkit text, newest first. */
import { applyBoardQuery, boardHref, parseBoardQuery, type BoardPost } from '../board-query'

function post(title: string, overrides: Partial<BoardPost> = {}): BoardPost & { id: string } {
  return {
    id: title,
    title,
    description: '',
    swapWish: null,
    kind: 'GIVE_AWAY',
    category: 'OTHER',
    reach: 'ORGANISATION',
    priceChf: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    ...overrides,
  }
}

const posts = [
  post('Velo für Damen', { kind: 'SELL', category: 'BIKES', priceChf: 60 }),
  post('Wasserkocher', { category: 'KITCHEN', createdAt: new Date('2026-12-05T10:00:00Z') }),
  post('Brief übersetzen', { kind: 'OFFER_HELP', category: 'TRANSLATION' }),
  post('Kinderbücher', { kind: 'SWAP', category: 'KIDS', swapWish: 'Velohelm' }),
  post('Regal', { kind: 'SELL', category: 'FURNITURE', reach: 'BUILDING', priceChf: 0 }),
]

const ids = (rows: { id: string }[]) => rows.map((row) => row.id)

describe('filters', () => {
  it('narrows by nature, kind, category and reach', () => {
    expect(ids(applyBoardQuery(posts, parseBoardQuery({ nature: 'SERVICE' })))).toEqual([
      'Brief übersetzen',
    ])
    expect(ids(applyBoardQuery(posts, parseBoardQuery({ kind: 'SELL' })))).toEqual([
      'Velo für Damen',
      'Regal',
    ])
    expect(ids(applyBoardQuery(posts, parseBoardQuery({ category: 'KIDS' })))).toEqual([
      'Kinderbücher',
    ])
    expect(ids(applyBoardQuery(posts, parseBoardQuery({ reach: 'BUILDING' })))).toEqual(['Regal'])
  })

  it('"free only" drops priced sales and swaps', () => {
    expect(ids(applyBoardQuery(posts, parseBoardQuery({ free: '1' }))).sort()).toEqual(
      ['Brief übersetzen', 'Regal', 'Wasserkocher'].sort(),
    )
  })

  it('ignores a filter value nobody can produce from the page', () => {
    expect(parseBoardQuery({ kind: 'SELL_SERVICES' }).facets).toEqual({})
  })
})

describe('search', () => {
  it('finds by title, description or swap wish, accent-insensitively', () => {
    expect(ids(applyBoardQuery(posts, parseBoardQuery({ q: 'velo' })))).toEqual([
      'Velo für Damen',
      'Kinderbücher',
    ])
    expect(ids(applyBoardQuery(posts, parseBoardQuery({ q: 'ubersetzen' })))).toEqual([
      'Brief übersetzen',
    ])
  })
})

describe('order and URLs', () => {
  it('lists newest first', () => {
    expect(ids(applyBoardQuery(posts, parseBoardQuery({})))[0]).toBe('Wasserkocher')
  })

  it('changing one filter keeps the others and the search', () => {
    const params = { q: 'velo', nature: 'GOODS' }
    const href = boardHref(params, parseBoardQuery(params), 'kind', 'SELL')
    const url = new URL(href, 'http://x')
    expect(url.searchParams.get('q')).toBe('velo')
    expect(url.searchParams.get('nature')).toBe('GOODS')
    expect(url.searchParams.get('kind')).toBe('SELL')
    expect(boardHref({}, parseBoardQuery({}), 'kind', null)).toBe('/portal/marketplace')
  })
})
