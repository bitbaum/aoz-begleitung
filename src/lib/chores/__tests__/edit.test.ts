import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: {},
}))
vi.mock('../standing', () => ({ recordChange: vi.fn(), reconcileFlatQuietly: vi.fn() }))

import { diffEdit } from '../edit'

const before = {
  title: 'Bad putzen',
  description: null,
  instructions: null,
  checklist: ['Boden gewischt'],
  category: 'CLEANING' as const,
  priority: 'NORMAL' as const,
  estimatedMinutes: 30,
  frequency: { kind: 'perWeek', times: 1 },
  excludedResidentIds: null,
  graceDays: null,
}

describe('diffEdit', () => {
  it('records only what actually changed, with from and to', () => {
    const { set, changes } = diffEdit(
      before,
      { title: 'Bad putzen', frequency: { kind: 'perWeek', times: 2 }, estimatedMinutes: 30 },
      ['a', 'b'],
    )
    expect(Object.keys(changes)).toEqual(['frequency'])
    expect(changes.frequency).toEqual({
      from: { kind: 'perWeek', times: 1 },
      to: { kind: 'perWeek', times: 2 },
    })
    expect(set).toEqual({ frequency: { kind: 'perWeek', times: 2 } })
  })

  it('stores who takes part as who does NOT, so newcomers take part by default', () => {
    const { set, changes } = diffEdit(before, { participantIds: ['a'] }, ['a', 'b', 'c'])
    expect(set.excludedResidentIds).toEqual(['b', 'c'])
    expect(changes.excludedResidentIds).toEqual({ from: null, to: ['b', 'c'] })
  })

  it('everyone taking part is no change from the default', () => {
    expect(diffEdit(before, { participantIds: ['a', 'b'] }, ['a', 'b']).changes).toEqual({})
  })

  it('clearing a field is a change to null', () => {
    const { changes } = diffEdit(
      { ...before, instructions: 'hinter dem Haus' },
      { instructions: null },
      [],
    )
    expect(changes.instructions).toEqual({ from: 'hinter dem Haus', to: null })
  })
})

import { canAnswerSwap, declinedAsk } from '../edit'

describe('canAnswerSwap', () => {
  const ask = { requestedById: 'misha', requestedResidentId: 'anna', isBroadcast: false }
  it('the person asked may answer; nobody else may', () => {
    expect(canAnswerSwap(ask, 'anna')).toBe(true)
    expect(canAnswerSwap(ask, 'selam')).toBe(false)
  })
  it('anyone may answer an ask to everyone — except the person who asked', () => {
    const broadcast = { ...ask, requestedResidentId: null, isBroadcast: true }
    expect(canAnswerSwap(broadcast, 'selam')).toBe(true)
    expect(canAnswerSwap(broadcast, 'misha')).toBe(false)
  })
})

describe('declinedAsk', () => {
  const ask = (id: string, by: string, status: string) => ({ id, status, requestedBy: { id: by } })
  it('tells the person who asked that they were turned down', () => {
    const asks = [ask('2', 'selam', 'PENDING'), ask('1', 'misha', 'DECLINED')]
    expect(declinedAsk(asks, 'misha')?.id).toBe('1')
    expect(declinedAsk(asks, 'selam')).toBeNull()
  })
  it('is over once they have asked again', () => {
    const asks = [ask('2', 'misha', 'PENDING'), ask('1', 'misha', 'DECLINED')]
    expect(declinedAsk(asks, 'misha')).toBeNull()
  })
})
