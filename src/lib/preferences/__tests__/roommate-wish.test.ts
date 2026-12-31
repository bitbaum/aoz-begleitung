import { composeRoommateWish, parseRoommateWish } from '../roommate-wish'

describe('roommate wish', () => {
  it.each([
    { ageRange: 'SIMILAR', words: 'Ruhig, gern jemand der kocht.' },
    { ageRange: '25-35', words: '' },
    { ageRange: '', words: 'Kein Rauch. Bitte.' },
  ])('comes back from storage as it was entered: %o', (wish) => {
    expect(parseRoommateWish(composeRoommateWish(wish))).toEqual(wish)
  })

  it('is nothing when both are blank', () => {
    expect(composeRoommateWish({ ageRange: '', words: '  ' })).toBeNull()
    expect(parseRoommateWish(null)).toEqual({ ageRange: '', words: '' })
  })

  it('keeps words written before the age group existed', () => {
    expect(parseRoommateWish('Altersgruppe egal, Hauptsache ruhig')).toEqual({
      ageRange: '',
      words: 'Altersgruppe egal, Hauptsache ruhig',
    })
  })
})
