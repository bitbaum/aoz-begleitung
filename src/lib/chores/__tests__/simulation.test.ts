import { describe, expect, it } from 'vitest'
import { buildSimulatedChores, coreTaskId } from '../simulation'

const units = [
  { id: 'u1', code: 'SIM-A', residentIds: ['r1', 'r2', 'r3'] },
  { id: 'u2', code: 'SIM-B', residentIds: [] },
]
const completions = [
  {
    id: 'c1',
    taskId: coreTaskId('SIM-A', 0),
    completedById: 'r1',
    completedAt: new Date('2026-12-01T10:00:00Z'),
  },
  {
    id: 'c2',
    taskId: coreTaskId('SIM-A', 0),
    completedById: 'r2',
    completedAt: new Date('2026-12-02T10:00:00Z'),
  },
  {
    id: 'c3',
    taskId: coreTaskId('SIM-A', 1),
    completedById: 'r3',
    completedAt: new Date('2026-12-09T10:00:00Z'),
  },
]

describe('buildSimulatedChores', () => {
  const plan = buildSimulatedChores(units, completions, '2026-12-09')

  it('gives the lived-in flat three rhythms and the empty flat none', () => {
    expect(plan.tasks.map((t) => t.housingUnitId)).toEqual(['u1', 'u1', 'u1'])
  })

  it('one DONE round per window, never this week (the engine hands that out)', () => {
    const done = plan.rounds.filter((r) => r.status === 'DONE')
    expect(done).toHaveLength(1)
    expect(done[0]).toMatchObject({ dueDate: '2026-12-06', doneByResidentId: 'r1' })
  })

  it('adds one missed round, one person away and a flat for the swap', () => {
    expect(plan.rounds.filter((r) => r.status === 'MISSED')).toHaveLength(1)
    expect(plan.pauses).toEqual([
      expect.objectContaining({ residentId: 'r3', startsOn: '2026-12-09', endsOn: '2026-12-30' }),
    ])
    expect(plan.swapUnit?.id).toBe('u1')
  })

  it('is the same on every run (deterministic ids)', () => {
    const again = buildSimulatedChores(units, [...completions].reverse(), '2026-12-09')
    expect(again.rounds.map((r) => r.id)).toEqual(plan.rounds.map((r) => r.id))
    expect(new Set(plan.rounds.map((r) => r.id)).size).toBe(plan.rounds.length)
  })
})
