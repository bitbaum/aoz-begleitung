import { describe, expect, it } from 'vitest'
import {
  compareCandidates,
  isPresent,
  pickNext,
  proratedBalances,
  type Stay,
  type TurnCandidate,
} from '../fairness'

const stays: Stay[] = [
  { personId: 'anna', from: '2026-11-01', until: null },
  { personId: 'misha', from: '2026-11-01', until: null },
]

describe('proratedBalances', () => {
  it('an even split while everybody is there, and the sum is zero', () => {
    const b = proratedBalances(
      [
        { personId: 'anna', day: '2026-12-02', minutes: 30 },
        { personId: 'anna', day: '2026-12-03', minutes: 30 },
      ],
      stays,
      [],
    )
    expect(b.get('anna')!.balanceMinutes).toBe(30)
    expect(b.get('misha')!.balanceMinutes).toBe(-30)
    const sum = [...b.values()].reduce((s, r) => s + r.balanceMinutes, 0)
    expect(sum).toBeCloseTo(0)
  })

  it('a newcomer owes nothing for the days before they moved in', () => {
    const withNewcomer: Stay[] = [...stays, { personId: 'selam', from: '2026-12-20', until: null }]
    const b = proratedBalances(
      [{ personId: 'anna', day: '2026-12-02', minutes: 60 }],
      withNewcomer,
      [],
    )
    expect(b.get('selam')!.balanceMinutes).toBe(0)
    expect(b.get('misha')!.balanceMinutes).toBe(-30)
  })

  it('somebody away is not charged a share of the work done while away', () => {
    const b = proratedBalances([{ personId: 'anna', day: '2026-12-05', minutes: 40 }], stays, [
      { personId: 'misha', from: '2026-12-01', until: '2026-12-20' },
    ])
    expect(b.get('misha')!.balanceMinutes).toBe(0)
    expect(b.get('anna')!.balanceMinutes).toBe(0)
  })

  it('work done by someone who has since moved out still counts and still sums to zero', () => {
    const b = proratedBalances(
      [{ personId: 'gone', day: '2026-12-02', minutes: 20 }],
      [...stays, { personId: 'gone', from: '2026-11-01', until: '2026-12-03' }],
      [],
    )
    const sum = [...b.values()].reduce((s, r) => s + r.balanceMinutes, 0)
    expect(sum).toBeCloseTo(0)
    expect(b.get('gone')!.doneMinutes).toBe(20)
  })

  it('a job done with nobody present falls on the doer', () => {
    const b = proratedBalances(
      [{ personId: 'anna', day: '2026-12-02', minutes: 20 }],
      [{ personId: 'anna', from: '2026-11-01', until: null }],
      [{ personId: 'anna', from: '2026-12-01', until: '2026-12-31' }],
    )
    expect(b.get('anna')!.balanceMinutes).toBe(0)
  })
})

describe('isPresent', () => {
  it('days are inclusive at both ends', () => {
    const pause = [{ personId: 'misha', from: '2026-12-01', until: '2026-12-10' }]
    expect(isPresent('misha', '2026-12-10', stays, pause)).toBe(false)
    expect(isPresent('misha', '2026-12-11', stays, pause)).toBe(true)
    expect(isPresent('misha', '2026-10-31', stays, pause)).toBe(false)
  })
})

describe('pickNext', () => {
  const c = (personId: string, balanceMinutes: number, lastTurn: string | null): TurnCandidate => ({
    personId,
    balanceMinutes,
    lastTurn,
    joined: '2026-11-01',
  })

  it('whoever is furthest behind goes next, and the reason says so', () => {
    expect(pickNext([c('anna', 10, null), c('misha', -25, null)])).toEqual({
      personId: 'misha',
      reason: { kind: 'behind', balanceMinutes: -25 },
    })
  })

  it('a tie goes to whoever had this task longest ago', () => {
    expect(pickNext([c('anna', 0, '2026-12-01'), c('misha', 0.4, '2026-11-20')])).toEqual({
      personId: 'misha',
      reason: { kind: 'leastRecent', lastTurn: '2026-11-20' },
    })
  })

  it('a newcomer who never had it counts as having had it on move-in day', () => {
    const newcomer = { ...c('zed', 0, null), joined: '2026-12-15' }
    expect(pickNext([newcomer, c('anna', 0, '2026-12-01')])!.personId).toBe('anna')
  })

  it('a last tie goes by id, so the result never depends on input order', () => {
    const a = c('anna', 0, null)
    const b = c('misha', 0, null)
    expect(pickNext([b, a])!.personId).toBe('anna')
    expect(pickNext([a, b])!.personId).toBe('anna')
    expect(compareCandidates(a, b)).toBeLessThan(0)
  })

  it('one participant: always them; none: nobody', () => {
    expect(pickNext([c('anna', 50, null)])).toEqual({ personId: 'anna', reason: { kind: 'only' } })
    expect(pickNext([])).toBeNull()
  })
})
