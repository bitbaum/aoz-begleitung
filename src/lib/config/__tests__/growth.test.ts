import { CADENCE, problemsOf } from '@bitbaum/adminkit/growth'
import { letter, type DraftValues } from '../growth'

const VALUES: DraftValues = {
  name: '',
  sender: 'Kim Muster',
  site: 'https://demo.example',
  password: 'geheim',
  presentation: null,
}

describe('the letters', () => {
  it.each(CADENCE.map((_, step) => step))('letter %i can be sent as it is', (step) => {
    for (const presentation of [null, 'https://demo.example/praesentation/abc']) {
      const draft = letter(step, { ...VALUES, presentation })
      expect({ step, problems: problemsOf(draft) }).toEqual({ step, problems: [] })
      expect(draft.body).toContain('Kim Muster')
    }
  })

  it('the first one says how to get in', () => {
    expect(letter(0, VALUES).body).toContain('https://demo.example\nPasswort: geheim')
  })

  it('without a password the gap is visible and the letter is not ready', () => {
    expect(problemsOf(letter(0, { ...VALUES, password: null }))).toContain('unfilled-slot')
  })

  it('claims no result and names no price', () => {
    const all = CADENCE.map((_, step) => letter(step, VALUES).body).join(' ')
    expect(all).not.toMatch(/\d\s?%|CHF|Franken|spart|bewährt/)
  })
})
