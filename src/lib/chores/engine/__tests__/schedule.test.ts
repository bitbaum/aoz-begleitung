import { describe, expect, it } from 'vitest'
import { addDays } from '@bitbaum/whenkit'
import {
  daysOf,
  mondayOf,
  nextWindow,
  parseFrequency,
  windowContaining,
  type Frequency,
} from '../schedule'

// 2026-12-07 is a Monday.
const MON = '2026-12-07'

describe('parseFrequency', () => {
  it('accepts each kind and normalises weekdays', () => {
    expect(parseFrequency({ kind: 'perWeek', times: 2 })).toEqual({ kind: 'perWeek', times: 2 })
    expect(parseFrequency({ kind: 'weekdays', days: [5, 2, 2] })).toEqual({
      kind: 'weekdays',
      days: [2, 5],
    })
    expect(parseFrequency({ kind: 'everyNDays', every: 3, anchor: MON })).toEqual({
      kind: 'everyNDays',
      every: 3,
      anchor: MON,
    })
  })

  it.each([
    null,
    'weekly',
    { kind: 'perWeek', times: 0 },
    { kind: 'perWeek', times: 8 },
    { kind: 'perWeek', times: 1.5 },
    { kind: 'perMonth', times: 99 },
    { kind: 'weekdays', days: [] },
    { kind: 'weekdays', days: [7] },
    { kind: 'everyNDays', every: 3, anchor: '7.12.2026' },
    { kind: 'everyNDays', every: 0, anchor: MON },
    { kind: 'sometimes' },
  ])('rejects %j as no schedule', (value) => {
    expect(parseFrequency(value)).toBeNull()
  })
})

describe('windowContaining', () => {
  it('weekly = Monday to Sunday', () => {
    const f: Frequency = { kind: 'perWeek', times: 1 }
    expect(windowContaining(f, '2026-12-10')).toEqual({ start: MON, due: '2026-12-13' })
    expect(mondayOf('2026-12-13')).toBe(MON)
  })

  it('2× a week = Mon–Wed and Thu–Sun', () => {
    const f: Frequency = { kind: 'perWeek', times: 2 }
    expect(windowContaining(f, MON)).toEqual({ start: MON, due: '2026-12-09' })
    expect(windowContaining(f, '2026-12-11')).toEqual({ start: '2026-12-10', due: '2026-12-13' })
  })

  it('Tuesday and Friday are single days; the gap belongs to the next one', () => {
    const f: Frequency = { kind: 'weekdays', days: [2, 5] }
    expect(windowContaining(f, MON)).toEqual({ start: '2026-12-08', due: '2026-12-08' })
    expect(windowContaining(f, '2026-12-09')).toEqual({ start: '2026-12-11', due: '2026-12-11' })
  })

  it('monthly splits the calendar month, including February', () => {
    const f: Frequency = { kind: 'perMonth', times: 2 }
    expect(windowContaining(f, '2027-02-20')).toEqual({ start: '2027-02-15', due: '2027-02-28' })
    expect(windowContaining({ kind: 'perMonth', times: 1 }, '2026-12-31')).toEqual({
      start: '2026-12-01',
      due: '2026-12-31',
    })
  })

  it('every N days counts from the anchor, also backwards', () => {
    const f: Frequency = { kind: 'everyNDays', every: 3, anchor: MON }
    expect(windowContaining(f, '2026-12-11')).toEqual({ start: '2026-12-10', due: '2026-12-12' })
    expect(windowContaining(f, '2026-12-06')).toEqual({ start: '2026-12-04', due: '2026-12-06' })
  })

  it('windows of a partitioning frequency never overlap and leave no gap', () => {
    for (const f of [
      { kind: 'perWeek', times: 3 },
      { kind: 'perMonth', times: 4 },
      { kind: 'everyNDays', every: 5, anchor: MON },
    ] as Frequency[]) {
      let window = windowContaining(f, MON)
      for (let i = 0; i < 20; i++) {
        const next = nextWindow(f, window.due, window.due)
        expect(next.start).toBe(addDays(window.due, 1))
        expect(daysOf(next).length).toBeGreaterThan(0)
        window = next
      }
    }
  })
})

describe('nextWindow', () => {
  const weekly: Frequency = { kind: 'perWeek', times: 1 }

  it('a new task starts with the window containing today', () => {
    expect(nextWindow(weekly, null, '2026-12-10')).toEqual({ start: MON, due: '2026-12-13' })
  })

  it('after a round, the next starts the day after its due date', () => {
    expect(nextWindow(weekly, '2026-12-13', '2026-12-09')).toEqual({
      start: '2026-12-14',
      due: '2026-12-20',
    })
  })

  it('rounds that passed while nobody held them are not created retroactively', () => {
    expect(nextWindow(weekly, '2026-11-01', '2026-12-10')).toEqual({
      start: MON,
      due: '2026-12-13',
    })
  })

  it('a changed frequency never covers a day twice', () => {
    // Old round ran to Wednesday; new frequency is weekly (Mon–Sun).
    expect(nextWindow(weekly, '2026-12-09', '2026-12-08')).toEqual({
      start: '2026-12-10',
      due: '2026-12-13',
    })
  })

  it('daylight saving: the Sunday the clocks change is still one day', () => {
    // Europe: 2026-10-25 and 2027-03-28 are 25 h / 23 h days.
    expect(windowContaining(weekly, '2026-10-25')).toEqual({
      start: '2026-10-19',
      due: '2026-10-25',
    })
    expect(nextWindow(weekly, '2027-03-28', '2027-03-28')).toEqual({
      start: '2027-03-29',
      due: '2027-04-04',
    })
  })
})
