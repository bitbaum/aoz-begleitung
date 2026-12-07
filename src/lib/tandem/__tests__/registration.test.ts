import { describe, expect, it } from 'vitest'
import {
  REGISTRATION_LIMIT,
  allowRegistration,
  parseRegistration,
  parseTandemRequest,
} from '@/lib/tandem/registration'

function form(entries: [string, string][]): FormData {
  const data = new FormData()
  for (const [key, value] of entries) data.append(key, value)
  return data
}

const valid: [string, string][] = [
  ['firstName', 'Anna'],
  ['lastName', 'Muster'],
  ['email', ' Anna@Example.CH '],
  ['languages', 'de'],
  ['languages', 'xx'],
  ['offers', 'CONVERSATION'],
  ['availability', 'WEEKEND'],
  ['codeOfConduct', 'on'],
]

describe('public tandem registration', () => {
  it('accepts the minimum and normalises the address', () => {
    const parsed = parseRegistration(form(valid))
    expect(parsed.success).toBe(true)
    expect(parsed.data?.email).toBe('anna@example.ch')
    // An unknown language code is dropped, never stored.
    expect(parsed.data?.languages).toEqual(['de'])
  })

  it('requires the code-of-conduct consent', () => {
    const parsed = parseRegistration(form(valid.filter(([key]) => key !== 'codeOfConduct')))
    expect(parsed.success).toBe(false)
  })

  it('requires an offer from the configured list', () => {
    const withoutOffer = valid.filter(([key]) => key !== 'offers')
    expect(parseRegistration(form([...withoutOffer, ['offers', 'HEALING']])).success).toBe(false)
  })

  it('refuses a filled honeypot', () => {
    expect(parseRegistration(form([...valid, ['website', 'http://spam']])).success).toBe(false)
  })

  it('is throttled per address, and one address does not use up another', () => {
    const ip = `203.0.113.${Math.floor(Math.random() * 200)}`
    for (let i = 0; i < REGISTRATION_LIMIT.limit; i++) expect(allowRegistration(ip)).toBe(true)
    expect(allowRegistration(ip)).toBe(false)
    expect(allowRegistration(`${ip}-other`)).toBe(true)
  })
})

describe("a client's tandem request", () => {
  it('needs a first name, a wish, a language and a time', () => {
    const ok = parseTandemRequest(
      form([
        ['shownName', 'Semhar'],
        ['wants', 'COMPUTER'],
        ['languages', 'ti'],
        ['availability', 'WEEKDAY_EVENING'],
      ]),
    )
    expect(ok.success).toBe(true)
    expect(parseTandemRequest(form([['shownName', 'Semhar']])).success).toBe(false)
  })
})
