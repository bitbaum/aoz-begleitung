import { BOARD_QUERY_MAX, boardQuery, searchOpenBoard } from '../board-search'

const KITCHEN = {
  id: 'a',
  title: 'Küchenhilfe',
  organisation: 'Restaurant Lindenhof',
  location: 'Zürich Kreis 1',
  description: 'Gemüse rüsten, abwaschen',
  original: null,
}
const OFFICE = {
  id: 'b',
  title: 'Büroassistenz',
  organisation: 'Stiftung Brücke',
  location: 'Winterthur',
  description: 'Ablage und Telefon',
  original: null,
}
// Shown to a Ukrainian reader: translated text, German original alongside.
const CARE_TRANSLATED = {
  id: 'c',
  title: 'Супровід літніх людей',
  organisation: 'Altersheim Sonnmatt',
  location: 'Zürich',
  description: 'Прогулянки та читання',
  original: { title: 'Begleitung und Pflege', description: 'Spaziergänge und Vorlesen' },
}
const BOARD = [KITCHEN, OFFICE, CARE_TRANSLATED]

describe('searchOpenBoard', () => {
  it('returns the board unchanged for an empty query', () => {
    expect(searchOpenBoard(BOARD, '')).toEqual(BOARD)
  })

  it('finds a listing by its title', () => {
    expect(searchOpenBoard(BOARD, 'Küche').map((l) => l.id)).toEqual(['a'])
  })

  it('forgives a typo', () => {
    expect(searchOpenBoard(BOARD, 'Buroassistens').map((l) => l.id)).toContain('b')
  })

  it('finds a place by town', () => {
    expect(searchOpenBoard(BOARD, 'Winterthur').map((l) => l.id)).toEqual(['b'])
  })

  it('finds a translated listing by the German word on the workplace door', () => {
    expect(searchOpenBoard(BOARD, 'Pflege').map((l) => l.id)).toEqual(['c'])
  })

  it('finds a translated listing in the reader’s own language', () => {
    expect(searchOpenBoard(BOARD, 'читання').map((l) => l.id)).toEqual(['c'])
  })

  it('returns nothing when nothing matches', () => {
    expect(searchOpenBoard(BOARD, 'Astronaut')).toEqual([])
  })
})

describe('boardQuery', () => {
  it('trims what was typed', () => {
    expect(boardQuery('  Küche ')).toBe('Küche')
  })

  it('treats a missing parameter as no search', () => {
    expect(boardQuery(undefined)).toBe('')
  })

  it('takes the first of a repeated parameter', () => {
    expect(boardQuery(['Büro', 'Küche'])).toBe('Büro')
  })

  it('bounds an oversized query', () => {
    expect(boardQuery('x'.repeat(500))).toHaveLength(BOARD_QUERY_MAX)
  })
})
