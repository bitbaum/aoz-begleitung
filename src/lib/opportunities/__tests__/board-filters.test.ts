import { listkitFilterBar } from '@/components/lists/filter-model'
import {
  filterBoard,
  hoursBucket,
  permitLetterFor,
  townOf,
  type FilterableListing,
} from '../board-filters'

type Row = FilterableListing & { id: string }

const rows: Row[] = [
  {
    id: 'job',
    kind: 'EMPLOYMENT',
    location: '8005 Zürich, Langstrasse 1',
    germanLevel: 'B1',
    hoursPerWeek: 40,
  },
  { id: 'cafe', kind: 'VOLUNTEERING', location: 'Winterthur', germanLevel: 'A1', hoursPerWeek: 4 },
  {
    id: 'gep',
    kind: 'OCCUPATION_PROGRAMME',
    programme: 'GEP',
    location: 'Zürich',
    germanLevel: null,
    hoursPerWeek: null,
  },
  { id: 'office', kind: 'INTERNSHIP', location: null, germanLevel: 'C1', hoursPerWeek: 20 },
]

const ids = (params: Record<string, string>) => filterBoard(rows, params).rows.map((r) => r.id)

describe('the client board filters (listkit)', () => {
  it('an empty selection filters nothing', () => {
    expect(ids({})).toEqual(['job', 'cafe', 'gep', 'office'])
  })

  it('filters by kind and by programme', () => {
    expect(ids({ kind: 'VOLUNTEERING' })).toEqual(['cafe'])
    expect(ids({ prog: 'GEP' })).toEqual(['gep'])
  })

  it('reads a town out of a free-text location', () => {
    expect(townOf('8005 Zürich, Langstrasse 1')).toBe('Zürich')
    expect(townOf('Langstrasse 1, 8005 Zürich')).toBe('Zürich')
    expect(townOf('Winterthur')).toBe('Winterthur')
    expect(townOf(null)).toBeNull()
    expect(ids({ town: 'Zürich' })).toEqual(['job', 'gep'])
  })

  it('German "at most": a harder requirement leaves, an unstated one stays', () => {
    expect(ids({ de: 'A2' })).toEqual(['cafe', 'gep'])
    expect(ids({ de: 'B1' })).toEqual(['job', 'cafe', 'gep'])
  })

  it('hours "at most": more hours leave, unstated hours stay', () => {
    expect(hoursBucket(null)).toBe('NONE')
    expect(hoursBucket(4)).toBe('4')
    expect(hoursBucket(10)).toBe('12')
    expect(hoursBucket(60)).toBe('MORE')
    expect(ids({ hours: '20' })).toEqual(['cafe', 'gep', 'office'])
    expect(ids({ hours: '4' })).toEqual(['cafe', 'gep'])
  })

  it('drops values that are not on offer instead of filtering by them', () => {
    expect(ids({ kind: 'NOT_A_KIND', town: 'Atlantis' })).toEqual(['job', 'cafe', 'gep', 'office'])
  })

  it('a filter link keeps every other choice and drops outcome banners', () => {
    const params = { q: 'Küche', permit: 'B', ok: 'found', de: 'B1' }
    const result = filterBoard(rows, params)
    // The link the page's FilterBar draws for that chip.
    const href = listkitFilterBar({
      path: '/portal/opportunities',
      params,
      spec: result.spec,
      query: result.query,
      drop: ['ok', 'error'],
      search: { label: 'Suchen' },
      facets: [
        {
          key: 'kind',
          label: 'Art',
          anyLabel: 'Alle',
          options: [{ value: 'EMPLOYMENT', label: 'E' }],
        },
      ],
    }).facets[0].options[0].href!
    const url = new URL(href, 'https://x')
    expect(url.searchParams.get('kind')).toBe('EMPLOYMENT')
    expect(url.searchParams.get('q')).toBe('Küche')
    expect(url.searchParams.get('permit')).toBe('B')
    expect(url.searchParams.get('de')).toBe('B1')
    expect(url.searchParams.get('ok')).toBeNull()
  })
})

describe('which permit letter the board reads', () => {
  it('URL first, then the remembered choice, then the reader’s own fact', () => {
    expect(permitLetterFor({ param: 'F', cookie: 'B', ownFact: 'N' })).toBe('F')
    expect(permitLetterFor({ param: null, cookie: 'B', ownFact: 'N' })).toBe('B')
    expect(permitLetterFor({ param: null, cookie: null, ownFact: 'N' })).toBe('N')
    expect(permitLetterFor({ param: null, cookie: null, ownFact: null })).toBeNull()
  })

  it('"all" is a real choice: it beats the remembered letter and the own fact', () => {
    expect(permitLetterFor({ param: 'all', cookie: 'B', ownFact: 'N' })).toBeNull()
    expect(permitLetterFor({ param: null, cookie: 'all', ownFact: 'N' })).toBeNull()
  })

  it('ignores junk', () => {
    expect(permitLetterFor({ param: 'X', cookie: 'Y', ownFact: null })).toBeNull()
  })
})
