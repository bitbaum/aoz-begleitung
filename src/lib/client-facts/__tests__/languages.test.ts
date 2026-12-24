import { knownLanguages, provenLevels } from '../languages'

describe('languages are asked once', () => {
  it('gathers what the profile and the CV already say, each language once', () => {
    expect(knownLanguages(['DE', 'ar', 'other'], [{ code: 'ar' }, { code: 'fr' }])).toEqual([
      'de',
      'ar',
      'fr',
    ])
    expect(knownLanguages(null)).toEqual([])
  })

  it('takes the best completed test as the level', () => {
    expect(
      provenLevels([
        { languageCode: 'de', cefrLevel: 'A2' },
        { languageCode: 'de', cefrLevel: 'B1' },
        { languageCode: 'en', cefrLevel: null },
        { languageCode: 'fr', cefrLevel: 'gut' },
      ]),
    ).toEqual({ de: 'B1' })
  })
})
