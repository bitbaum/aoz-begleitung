import { describe, expect, it } from 'vitest'
import {
  explainPairing,
  suggestPairings,
  type PairingRequest,
  type PairingVolunteer,
} from '@/lib/tandem/pairing'

const request: PairingRequest = {
  id: 'r1',
  residentId: 'res1',
  wants: ['CONVERSATION', 'COMPUTER'],
  languages: ['de', 'ti'],
  availability: ['WEEKEND'],
  area: 'Altstetten',
}

const volunteer = (over: Partial<PairingVolunteer> = {}): PairingVolunteer => ({
  id: 'v1',
  firstName: 'Anna',
  status: 'ACTIVE',
  offers: ['CONVERSATION'],
  languages: ['de'],
  availability: ['WEEKEND'],
  area: 'altstetten ',
  ...over,
})

describe('a pairing suggestion explains itself', () => {
  it('names every reason it was made', () => {
    const s = explainPairing(request, volunteer())!
    expect(s.reasons).toEqual([
      { kind: 'LANGUAGE', values: ['de'] },
      { kind: 'OFFER', values: ['CONVERSATION'] },
      { kind: 'TIME', values: ['WEEKEND'] },
      { kind: 'AREA', values: ['Altstetten'] },
    ])
    expect(s.gaps).toEqual([])
  })

  it('names what does not match instead of hiding it', () => {
    const s = explainPairing(
      request,
      volunteer({ availability: ['WEEKDAY_EVENING'], area: 'Oerlikon' }),
    )!
    expect(s.gaps).toEqual(['NO_COMMON_TIME', 'DIFFERENT_AREA'])
    expect(explainPairing(request, volunteer({ area: null }))!.gaps).toContain('AREA_UNKNOWN')
  })

  it('needs a language in common', () => {
    expect(explainPairing(request, volunteer({ languages: ['fr'] }))).toBeNull()
  })

  it('needs something the client wants that the volunteer offers', () => {
    expect(explainPairing(request, volunteer({ offers: ['SPORT'] }))).toBeNull()
  })

  it('only ever suggests ACTIVE volunteers — an unvetted one sees nobody', () => {
    for (const status of ['APPLIED', 'VETTED', 'PAUSED', 'DECLINED']) {
      expect({ status, s: explainPairing(request, volunteer({ status })) }).toEqual({
        status,
        s: null,
      })
    }
  })
})

describe('ranking', () => {
  it('ranks the closer match first and skips volunteers already proposed', () => {
    const near = volunteer({ id: 'near', firstName: 'Bea', offers: ['CONVERSATION', 'COMPUTER'] })
    const far = volunteer({ id: 'far', firstName: 'Cem', availability: [], area: null })
    expect(suggestPairings(request, [far, near]).map((s) => s.volunteerId)).toEqual(['near', 'far'])
    expect(
      suggestPairings(request, [far, near], new Set(['near'])).map((s) => s.volunteerId),
    ).toEqual(['far'])
  })
})
