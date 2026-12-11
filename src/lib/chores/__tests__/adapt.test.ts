import { describe, expect, it } from 'vitest'
import {
  completionFulfils,
  contributionsFrom,
  graceOf,
  planTasksFrom,
  staysFrom,
  turnsFrom,
  zurichDay,
  DEFAULT_GRACE_DAYS,
} from '../adapt'

describe('zurichDay', () => {
  it('a job done at 00:30 Zurich time counts for that Zurich day, summer and winter', () => {
    // 2026-07-14 22:30 UTC = 15 July 00:30 CEST (UTC+2)
    expect(zurichDay(new Date('2026-07-14T22:30:00Z'))).toBe('2026-07-15')
    // 2026-12-14 23:30 UTC = 15 Dec 00:30 CET (UTC+1)
    expect(zurichDay(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15')
    expect(zurichDay(new Date('2026-12-14T22:59:00Z'))).toBe('2026-12-14')
  })

  it('the night the clocks go back still maps to one day', () => {
    // 2026-10-25 00:30 UTC = 02:30 CEST, before the change to CET at 03:00
    expect(zurichDay(new Date('2026-10-25T00:30:00Z'))).toBe('2026-10-25')
    expect(zurichDay(new Date('2026-10-25T22:59:00Z'))).toBe('2026-10-25')
    expect(zurichDay(new Date('2026-10-25T23:00:00Z'))).toBe('2026-10-26')
  })
})

describe('staysFrom', () => {
  const base = { updatedAt: new Date('2026-12-05T10:00:00Z') }
  it('an active placement is an open stay; a placeholder is nobody', () => {
    expect(
      staysFrom([
        {
          ...base,
          residentId: 'a',
          startDate: new Date('2026-11-01T10:00:00Z'),
          endDate: null,
          status: 'ACTIVE',
        },
        {
          ...base,
          residentId: 'ghost',
          startDate: new Date('2026-11-01T10:00:00Z'),
          endDate: null,
          status: 'ACTIVE',
          isPlaceholder: true,
        },
      ]),
    ).toEqual([{ personId: 'a', from: '2026-11-01', until: null }])
  })

  it('an ended placement without an end date ended when it was last touched', () => {
    expect(
      staysFrom([
        {
          ...base,
          residentId: 'b',
          startDate: new Date('2026-10-01T10:00:00Z'),
          endDate: null,
          status: 'ENDED',
        },
      ]),
    ).toEqual([{ personId: 'b', from: '2026-10-01', until: '2026-12-05' }])
  })
})

describe('contributionsFrom', () => {
  it('weights a completion like the balance card: logged, then estimate, then default', () => {
    const at = new Date('2026-12-03T10:00:00Z')
    expect(
      contributionsFrom([
        { completedById: 'a', completedAt: at, durationMinutes: 40, taskEstimatedMinutes: 30 },
        { completedById: 'b', completedAt: at, durationMinutes: null, taskEstimatedMinutes: 30 },
        { completedById: 'c', completedAt: at, durationMinutes: null, taskEstimatedMinutes: null },
      ]).map((c) => c.minutes),
    ).toEqual([40, 30, 15])
  })
})

describe('planTasksFrom', () => {
  const task = {
    id: 't',
    frequency: { kind: 'perWeek', times: 1 },
    archivedAt: null,
    isCompleted: false,
    graceDays: null,
    estimatedMinutes: 30,
    excludedResidentIds: null,
  }
  it('finds the open round and the latest due date', () => {
    const [plan] = planTasksFrom(
      [task],
      [
        {
          id: 'r1',
          taskId: 't',
          windowStart: '2026-11-30',
          dueDate: '2026-12-06',
          status: 'DONE',
          assignedResidentId: 'a',
          doneByResidentId: 'a',
          exemptResidentIds: [],
        },
        {
          id: 'r2',
          taskId: 't',
          windowStart: '2026-12-07',
          dueDate: '2026-12-13',
          status: 'OPEN',
          assignedResidentId: 'b',
          doneByResidentId: null,
          exemptResidentIds: null,
        },
      ],
    )
    expect(plan.open).toMatchObject({ id: 'r2', personId: 'b', exempt: [] })
    expect(plan.lastDue).toBe('2026-12-13')
    expect(plan.graceDays).toBe(DEFAULT_GRACE_DAYS)
    expect(plan.excluded).toEqual([])
  })

  it('a malformed stored frequency reads as unscheduled, never throws', () => {
    expect(planTasksFrom([{ ...task, frequency: { kind: 'often' } }], [])[0].frequency).toBeNull()
  })

  it('a finished one-time or archived task gets no rounds', () => {
    expect(planTasksFrom([{ ...task, isCompleted: true }], [])[0].archived).toBe(true)
    expect(planTasksFrom([{ ...task, archivedAt: new Date() }], [])[0].archived).toBe(true)
  })
})

describe('graceOf', () => {
  it('falls back to the default outside 0–14', () => {
    expect(graceOf({ graceDays: 0 })).toBe(0)
    expect(graceOf({ graceDays: 99 })).toBe(DEFAULT_GRACE_DAYS)
    expect(graceOf({ graceDays: null })).toBe(DEFAULT_GRACE_DAYS)
  })
})

describe('turnsFrom', () => {
  it('both the holder and the doer had the task that day', () => {
    expect(
      turnsFrom([
        {
          id: 'r',
          taskId: 't',
          windowStart: 'x',
          dueDate: '2026-12-06',
          status: 'DONE',
          assignedResidentId: 'a',
          doneByResidentId: 'b',
          exemptResidentIds: [],
        },
      ]),
    ).toEqual([
      { taskId: 't', personId: 'a', day: '2026-12-06' },
      { taskId: 't', personId: 'b', day: '2026-12-06' },
    ])
  })
})

describe('completionFulfils', () => {
  it('counts from the day before the round opens (the bin goes out the night before)', () => {
    expect(completionFulfils({ windowStart: '2026-12-08' }, '2026-12-07')).toBe(true)
    expect(completionFulfils({ windowStart: '2026-12-08' }, '2026-12-10')).toBe(true)
    expect(completionFulfils({ windowStart: '2026-12-08' }, '2026-12-06')).toBe(false)
  })
})
