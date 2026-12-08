import { describe, expect, it } from 'vitest'
import { planFlat, type PlanInput, type PlanTask } from '../plan'

const TODAY = '2026-12-09' // Wednesday
const weekly = { kind: 'perWeek', times: 1 } as const

function task(overrides: Partial<PlanTask> = {}): PlanTask {
  return {
    id: 'bath',
    frequency: weekly,
    archived: false,
    graceDays: 2,
    minutes: 30,
    excluded: [],
    open: null,
    lastDue: null,
    ...overrides,
  }
}

function input(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    today: TODAY,
    tasks: [task()],
    stays: [
      { personId: 'anna', from: '2026-11-01', until: null },
      { personId: 'misha', from: '2026-11-01', until: null },
    ],
    pauses: [],
    done: [],
    turns: [],
    ...overrides,
  }
}

const open = (personId: string | null, due = '2026-12-13', start = '2026-12-07') => ({
  id: 'r1',
  start,
  due,
  personId,
  exempt: [] as string[],
})

describe('planFlat — creating rounds', () => {
  it('puts this week on whoever is furthest behind', () => {
    const actions = planFlat(
      input({ done: [{ personId: 'anna', day: '2026-12-02', minutes: 30 }] }),
    )
    expect(actions).toEqual([
      {
        type: 'create',
        taskId: 'bath',
        window: { start: '2026-12-07', due: '2026-12-13' },
        personId: 'misha',
        reason: { kind: 'behind', balanceMinutes: -15 },
      },
    ])
  })

  it('a flat with nobody living there gets no rounds', () => {
    expect(planFlat(input({ stays: [] }))).toEqual([])
  })

  it('everyone away on the due day: the round waits', () => {
    const pauses = ['anna', 'misha'].map((personId) => ({
      personId,
      from: '2026-12-01',
      until: '2026-12-31',
    }))
    expect(planFlat(input({ pauses }))).toEqual([])
  })

  it('a task with one participant always goes to them', () => {
    const actions = planFlat(input({ tasks: [task({ excluded: ['anna'] })] }))
    expect(actions[0]).toMatchObject({ personId: 'misha', reason: { kind: 'only' } })
  })

  it('somebody away ("abwesend bis") gets no turn', () => {
    const actions = planFlat(
      input({
        pauses: [{ personId: 'misha', from: '2026-12-01', until: '2026-12-20' }],
        done: [{ personId: 'anna', day: '2026-12-02', minutes: 90 }],
      }),
    )
    expect(actions[0]).toMatchObject({ personId: 'anna' })
  })

  it('two tasks due the same week do not both land on the one who was behind', () => {
    const actions = planFlat(
      input({
        tasks: [task({ id: 'a-bath' }), task({ id: 'b-floor', minutes: 25 })],
        done: [{ personId: 'anna', day: '2026-12-02', minutes: 20 }],
      }),
    )
    expect(actions.map((a) => (a.type === 'create' ? a.personId : null))).toEqual(['misha', 'anna'])
  })

  it('a newcomer joins at a fair starting point, not with a debt', () => {
    const actions = planFlat(
      input({
        stays: [
          { personId: 'anna', from: '2026-11-01', until: null },
          { personId: 'misha', from: '2026-11-01', until: null },
          { personId: 'selam', from: '2026-12-08', until: null },
        ],
        done: [
          { personId: 'anna', day: '2026-12-02', minutes: 60 },
          { personId: 'misha', day: '2026-12-03', minutes: 20 },
        ],
      }),
    )
    // misha −20, anna +20, selam 0: misha goes, not the newcomer.
    expect(actions[0]).toMatchObject({ personId: 'misha' })
  })

  it('archived or unscheduled tasks get no rounds', () => {
    expect(planFlat(input({ tasks: [task({ archived: true })] }))).toEqual([])
    expect(planFlat(input({ tasks: [task({ frequency: null })] }))).toEqual([])
  })
})

describe('planFlat — open rounds', () => {
  it('converges: a held round that is fine changes nothing', () => {
    expect(planFlat(input({ tasks: [task({ open: open('anna') })] }))).toEqual([])
  })

  it('stays visible while overdue within the grace days', () => {
    const t = task({ open: open('anna', '2026-12-07', '2026-12-01') })
    expect(planFlat(input({ tasks: [t] }))).toEqual([])
  })

  it('after the grace days it is missed, and the next round is put on someone', () => {
    const t = task({ open: open('anna', '2026-12-06', '2026-11-30'), lastDue: '2026-12-06' })
    const actions = planFlat(input({ tasks: [t] }))
    expect(actions[0]).toEqual({ type: 'miss', taskId: 'bath', roundId: 'r1' })
    expect(actions[1]).toMatchObject({
      type: 'create',
      window: { start: '2026-12-07', due: '2026-12-13' },
    })
  })

  it('a missed round does not pile up: only ONE next round, never the skipped ones', () => {
    const t = task({ open: open('anna', '2026-11-15', '2026-11-09'), lastDue: '2026-11-15' })
    const creates = planFlat(input({ tasks: [t] })).filter((a) => a.type === 'create')
    expect(creates).toHaveLength(1)
  })

  it('someone moves out mid-week: their open round goes to someone else', () => {
    const actions = planFlat(
      input({
        tasks: [task({ open: open('misha') })],
        stays: [
          { personId: 'anna', from: '2026-11-01', until: null },
          { personId: 'misha', from: '2026-11-01', until: '2026-12-10' },
        ],
      }),
    )
    expect(actions).toEqual([
      {
        type: 'reassign',
        taskId: 'bath',
        roundId: 'r1',
        personId: 'anna',
        reason: { kind: 'reassigned', fromPersonId: 'misha', because: 'left' },
      },
    ])
  })

  it('a pause covering the due day hands the round on', () => {
    const actions = planFlat(
      input({
        tasks: [task({ open: open('misha') })],
        pauses: [{ personId: 'misha', from: '2026-12-10', until: '2026-12-14' }],
      }),
    )
    expect(actions[0]).toMatchObject({
      personId: 'anna',
      reason: { kind: 'reassigned', because: 'away' },
    })
  })

  it('an overdue round is not handed on because of a pause set afterwards', () => {
    const t = task({ open: open('misha', '2026-12-08', '2026-12-02') })
    const actions = planFlat(
      // The pause even covers the (past) due day — e.g. recorded by staff afterwards.
      input({
        tasks: [t],
        pauses: [{ personId: 'misha', from: '2026-12-07', until: '2026-12-20' }],
      }),
    )
    expect(actions).toEqual([])
  })

  it('a one-off exemption hands the round on and says so', () => {
    const t = task({ open: { ...open('misha'), exempt: ['misha'] } })
    expect(planFlat(input({ tasks: [t] }))[0]).toMatchObject({
      personId: 'anna',
      reason: { kind: 'exempt', fromPersonId: 'misha' },
    })
  })

  it('no longer taking part in the task hands the round on', () => {
    const t = task({ open: open('misha'), excluded: ['misha'] })
    expect(planFlat(input({ tasks: [t] }))[0]).toMatchObject({
      reason: { kind: 'reassigned', because: 'excluded' },
    })
  })

  it('the last person moves out: the round is left unheld, not deleted', () => {
    const actions = planFlat(
      input({
        tasks: [task({ open: open('misha') })],
        stays: [{ personId: 'misha', from: '2026-11-01', until: '2026-12-08' }],
      }),
    )
    expect(actions).toEqual([
      { type: 'reassign', taskId: 'bath', roundId: 'r1', personId: null, reason: null },
    ])
    // …and a second pass over the result is quiet.
    const again = planFlat(
      input({
        tasks: [task({ open: open(null) })],
        stays: [{ personId: 'misha', from: '2026-11-01', until: '2026-12-08' }],
      }),
    )
    expect(again).toEqual([])
  })

  it('archiving cancels the open round', () => {
    expect(planFlat(input({ tasks: [task({ archived: true, open: open('anna') })] }))).toEqual([
      { type: 'cancel', taskId: 'bath', roundId: 'r1' },
    ])
  })
})
