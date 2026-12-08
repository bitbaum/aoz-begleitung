import {
  allHelpers,
  helpersFor,
  WHO_HELPS,
  type HelperInputs,
  type WhoHelpsArea,
} from '@/lib/config/who-helps'
import { PORTAL_SIDEBAR_GROUPS } from '@/lib/config/navigation'

const inputs: HelperInputs = {
  seats: [
    { role: 'HOUSING', staffId: 'u-housing', staffName: 'Betreuung A' },
    { role: 'SOCIAL', staffId: 'u-housing', staffName: 'Betreuung A' },
    { role: 'JOB', staffId: null, staffName: null },
    { role: 'VOLUNTEERING', staffId: 'u-vol', staffName: 'Freiwillige B' },
  ],
  unitProperty: [{ staffId: 'u-prop', name: 'Liegenschaft C' }],
}

describe('«Wer hilft» per life area', () => {
  it('names a source list for every life area the sidebar draws', () => {
    for (const group of PORTAL_SIDEBAR_GROUPS) {
      const sources = WHO_HELPS[group as WhoHelpsArea]
      expect({ group, sources: (sources?.length ?? 0) > 0 }).toEqual({ group, sources: true })
    }
  })

  it('puts the housing seat first for the flat, then the property desk', () => {
    expect(helpersFor('living', inputs).map((h) => [h.staffId, h.roles])).toEqual([
      ['u-housing', ['HOUSING']],
      ['u-prop', ['PROPERTY']],
    ])
  })

  it('lists one person once, with every hat they wear in the area', () => {
    expect(helpersFor('health', inputs)).toEqual([
      { staffId: 'u-housing', name: 'Betreuung A', roles: ['HOUSING', 'SOCIAL'] },
    ])
  })

  it('skips an empty seat rather than showing a nameless helper', () => {
    expect(helpersFor('integration', inputs).map((h) => h.staffId)).toEqual(['u-vol'])
  })

  it('returns nobody when nobody is assigned — the card then says so', () => {
    expect(helpersFor('concerns', { seats: [], unitProperty: [] })).toEqual([])
  })

  it('collects every helper once as the possible addressees', () => {
    expect(
      allHelpers(inputs)
        .map((h) => h.staffId)
        .sort(),
    ).toEqual(['u-housing', 'u-prop', 'u-vol'])
  })
})
