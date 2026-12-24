import { describe, expect, it } from 'vitest'
import { isUpcoming, planView, type OpenPlan } from '@/lib/tandem/plan'
import { checkInDue, nextReview, type CheckIn } from '@/lib/tandem/review'
import { waitsOnClient } from '@/lib/tandem/waiting'

const now = new Date('2026-06-10T10:00:00.000Z')
const later = new Date('2026-06-12T16:00:00.000Z')
const before = new Date('2026-06-08T16:00:00.000Z')

const plan = (over: Partial<OpenPlan> = {}): OpenPlan => ({
  id: 'p1',
  startsAt: later,
  place: 'Bibliothek',
  proposedBy: 'CLIENT',
  confirmedAt: null,
  ...over,
})

describe('the next meeting, seen from one side', () => {
  it('waits for the one who suggested it and asks the other', () => {
    expect(planView(plan(), 'CLIENT', now).kind).toBe('WAITING')
    expect(planView(plan(), 'VOLUNTEER', now).kind).toBe('ANSWER')
  })
  it('is agreed, then asks both whether they met', () => {
    expect(planView(plan({ confirmedAt: now }), 'CLIENT', now).kind).toBe('AGREED')
    const over = plan({ confirmedAt: before, startsAt: before })
    expect(planView(over, 'CLIENT', now).kind).toBe('HELD')
    expect(planView(over, 'VOLUNTEER', now).kind).toBe('HELD')
  })
  it('a suggestion whose time passed unanswered makes room for a new one', () => {
    expect(planView(plan({ startsAt: before }), 'VOLUNTEER', now).kind).toBe('NONE')
    expect(isUpcoming(plan({ startsAt: before }), now)).toBe(false)
    expect(planView(undefined, 'CLIENT', now).kind).toBe('NONE')
  })
})

describe('how is it going', () => {
  const said = (party: CheckIn['party'], day: string): CheckIn => ({
    party,
    answer: 'GOOD',
    createdAt: new Date(`${day}T12:00:00.000Z`),
  })
  it('asks each side once from the review date on', () => {
    expect(checkInDue({ reviewOn: '2026-06-11' }, [], 'CLIENT', now)).toBe(false)
    expect(checkInDue({ reviewOn: '2026-06-10' }, [], 'CLIENT', now)).toBe(true)
    const answered = [said('CLIENT', '2026-06-10')]
    expect(checkInDue({ reviewOn: '2026-06-10' }, answered, 'CLIENT', now)).toBe(false)
    expect(checkInDue({ reviewOn: '2026-06-10' }, answered, 'VOLUNTEER', now)).toBe(true)
  })
  it('sets the next date only when both have answered this one', () => {
    const one = [said('CLIENT', '2026-06-10'), said('VOLUNTEER', '2026-03-01')]
    expect(nextReview({ reviewOn: '2026-06-10' }, one, now)).toBeNull()
    const both = [said('CLIENT', '2026-06-10'), said('VOLUNTEER', '2026-06-10')]
    expect(nextReview({ reviewOn: '2026-06-10' }, both, now)).toBe('2026-09-02')
  })
})

describe('what waits on the client', () => {
  const row = {
    status: 'ACTIVE',
    clientAgreedAt: now,
    reviewOn: '2026-07-01',
    plans: [] as OpenPlan[],
    checkIns: [] as CheckIn[],
  }
  it('counts an unanswered proposal and an unanswered time, not their own', () => {
    expect(waitsOnClient({ ...row, status: 'PROPOSED', clientAgreedAt: null }, now)).toBe(true)
    expect(waitsOnClient({ ...row, status: 'PROPOSED' }, now)).toBe(false)
    expect(waitsOnClient({ ...row, plans: [plan({ proposedBy: 'VOLUNTEER' })] }, now)).toBe(true)
    expect(waitsOnClient({ ...row, plans: [plan()] }, now)).toBe(false)
    expect(waitsOnClient(row, now)).toBe(false)
  })
})
