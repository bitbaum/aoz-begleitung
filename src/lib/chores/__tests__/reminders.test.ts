import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/notifications/deliver', () => ({ deliverPersonal: vi.fn() }))
vi.mock('../standing', () => ({ flatsWithStandingTasks: vi.fn(), reconcileFlat: vi.fn() }))

import { choreReminderContent, reminderKind, reminderPeriodKey } from '../reminders'

describe('reminderKind', () => {
  const round = { status: 'OPEN', dueDate: '2026-12-09', assignedResidentId: 'r1' }
  it('on the due day, then overdue; nothing before, nothing when closed or unheld', () => {
    expect(reminderKind(round, '2026-12-09')).toBe('due')
    expect(reminderKind(round, '2026-12-10')).toBe('overdue')
    expect(reminderKind(round, '2026-12-08')).toBeNull()
    expect(reminderKind({ ...round, status: 'DONE' }, '2026-12-09')).toBeNull()
    expect(reminderKind({ ...round, assignedResidentId: null }, '2026-12-09')).toBeNull()
  })

  it('once per round and kind — the overdue key does not change day by day', () => {
    expect(reminderPeriodKey('r', 'overdue')).toBe('chore:r:overdue')
    expect(reminderPeriodKey('r', 'due')).not.toBe(reminderPeriodKey('r', 'overdue'))
  })
})

describe('choreReminderContent', () => {
  it('is written in the person’s language with the task and date filled in', () => {
    const de = choreReminderContent({ title: 'Bad putzen', dueDate: '2026-12-09' }, 'overdue', 'de')
    expect(de.body).toContain('Bad putzen')
    expect(de.body).not.toContain('«')
    const uk = choreReminderContent({ title: 'Bad putzen', dueDate: '2026-12-09' }, 'due', 'uk')
    expect(uk.subject).not.toBe(de.subject)
    expect(uk.lang).toBe('uk-UA')
  })
})
