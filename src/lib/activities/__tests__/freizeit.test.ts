import { describe, expect, it } from 'vitest'
import { filterFreizeit, freizeitTowns, runsThisWeek } from '@/lib/activities/freizeit'
import type { ActivityRecord } from '@/lib/config/activities'

type A = Pick<
  ActivityRecord,
  'cost' | 'town' | 'languages' | 'discountCards' | 'startsAt' | 'endsAt'
> & {
  id: string
}
const a = (id: string, over: Partial<A> = {}): A => ({
  id,
  cost: 'PAID',
  town: null,
  languages: [],
  discountCards: [],
  startsAt: null,
  endsAt: null,
  ...over,
})
const now = new Date('2026-12-07T09:00:00Z')

describe('Freizeit filters', () => {
  const list = [
    a('free', { cost: 'FREE', town: 'Zürich', languages: ['ar'] }),
    a('cheap', { cost: 'UNDER_10', town: 'zürich ' }),
    a('card', { cost: 'PAID', discountCards: ['KULTURLEGI'] }),
    a('paid'),
  ]

  it('"under CHF 10" includes free offers; "free" does not include cheap ones', () => {
    const ids = (cost: 'FREE' | 'UNDER_10' | 'DISCOUNT_CARD') =>
      filterFreizeit(list, { cost }, now).map((x) => x.id)
    expect(ids('FREE')).toEqual(['free'])
    expect(ids('UNDER_10')).toEqual(['free', 'cheap'])
    expect(ids('DISCOUNT_CARD')).toEqual(['card'])
  })

  it('matches the town case-insensitively and the language exactly', () => {
    expect(filterFreizeit(list, { town: 'ZÜRICH' }, now).map((x) => x.id)).toEqual([
      'free',
      'cheap',
    ])
    expect(filterFreizeit(list, { language: 'ar' }, now).map((x) => x.id)).toEqual(['free'])
  })

  it('lists each town once', () => {
    expect(freizeitTowns(list)).toEqual(['Zürich'])
  })
})

describe('this week', () => {
  it('counts an ongoing offer, and one that overlaps the next seven days', () => {
    expect(runsThisWeek({ startsAt: null, endsAt: null }, now)).toBe(true)
    expect(runsThisWeek({ startsAt: new Date('2026-12-10'), endsAt: null }, now)).toBe(true)
    expect(runsThisWeek({ startsAt: new Date('2026-12-20'), endsAt: null }, now)).toBe(false)
    expect(runsThisWeek({ startsAt: null, endsAt: new Date('2026-12-01') }, now)).toBe(false)
  })
})
