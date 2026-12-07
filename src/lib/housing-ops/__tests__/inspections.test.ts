import { describe, expect, it } from 'vitest'
import { inspectionKind, inspectionStatus, maintenanceCategory } from '@/lib/db'
import {
  INSPECTION_KINDS,
  INSPECTION_STATUSES,
  INSPECTION_TEMPLATES,
  MAX_FINDINGS,
} from '@/lib/config/inspections'
import { surveyQuestionsSchema } from '@/lib/surveys/questions'
import type { StaffCapabilities } from '@/lib/auth/role-policy'
import {
  canCancel,
  canSchedule,
  canSubmit,
  FINDING_CATEGORIES,
  maintenanceFromFinding,
  mayFillInspection,
  mayOpenInspection,
  moveOutInspectionValues,
  parseFindings,
  parseScheduleWindow,
  periodicDueList,
  storedQuestions,
  upcomingVisits,
} from '../inspections'

const viewer = (
  role: StaffCapabilities['role'],
  extra: Partial<StaffCapabilities> = {},
  id = 'u1',
) => ({ id, role, scope: 'OWN_DOMAIN' as const, isSystemAdmin: false, ...extra })

describe('config stays in step with the schema', () => {
  it('kinds, statuses and finding categories equal their enums', () => {
    expect([...INSPECTION_KINDS]).toEqual(inspectionKind.enumValues)
    expect([...INSPECTION_STATUSES]).toEqual(inspectionStatus.enumValues)
    expect([...FINDING_CATEGORIES]).toEqual(maintenanceCategory.enumValues)
  })

  it.each(INSPECTION_KINDS.map((kind) => [kind]))(
    'the %s template is a valid survey question list',
    (kind) => {
      const template = INSPECTION_TEMPLATES[kind]
      expect(template.kind).toBe(kind)
      expect(surveyQuestionsSchema.safeParse(template.questions).success).toBe(true)
    },
  )

  it('template ids are unique', () => {
    const ids = Object.values(INSPECTION_TEMPLATES).map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('a vacated room opens its move-out inspection', () => {
  it('keys it on the placement and snapshots the template', () => {
    const row = moveOutInspectionValues({ id: 'p1', housingUnitId: 'u1', spotId: 's1' }, 'staff')
    expect(row).toMatchObject({
      kind: 'MOVE_OUT',
      status: 'TO_SCHEDULE',
      housingUnitId: 'u1',
      spotId: 's1',
      sourcePlacementId: 'p1',
      templateId: INSPECTION_TEMPLATES.MOVE_OUT.id,
      createdById: 'staff',
    })
    expect(row.questions).toEqual(INSPECTION_TEMPLATES.MOVE_OUT.questions)
    // A copy: mutating the row must never reach the config.
    expect(row.questions).not.toBe(INSPECTION_TEMPLATES.MOVE_OUT.questions)
  })

  it('refuses a tampered snapshot', () => {
    expect(storedQuestions([{ id: 'x', type: 'nope' }])).toBeNull()
    expect(storedQuestions(INSPECTION_TEMPLATES.OTHER.questions)).not.toBeNull()
  })
})

describe('status transitions', () => {
  it('schedules and cancels only open inspections, submits only booked ones', () => {
    expect(INSPECTION_STATUSES.filter(canSchedule)).toEqual(['TO_SCHEDULE', 'SCHEDULED'])
    expect(INSPECTION_STATUSES.filter(canCancel)).toEqual(['TO_SCHEDULE', 'SCHEDULED'])
    expect(INSPECTION_STATUSES.filter(canSubmit)).toEqual(['SCHEDULED'])
  })
})

describe('parseScheduleWindow', () => {
  const now = new Date('2026-12-07T10:00:00Z')

  it('reads a Zurich wall-clock window', () => {
    const w = parseScheduleWindow('2026-12-10T09:00', '2026-12-10T11:00', now)
    expect(w).toEqual({
      ok: true,
      from: new Date('2026-12-10T08:00:00Z'),
      until: new Date('2026-12-10T10:00:00Z'),
    })
  })

  it.each([
    ['', '2026-12-10T11:00', 'invalid'],
    ['2026-12-10T11:00', '2026-12-10T09:00', 'order'],
    ['2026-12-10T11:00', '2026-12-10T11:00', 'order'],
    ['2026-12-01T09:00', '2026-12-01T10:00', 'past'],
    ['2026-12-10T07:00', '2026-12-10T18:00', 'tooLong'],
  ])('refuses %s → %s as %s', (from, until, error) => {
    expect(parseScheduleWindow(from, until, now)).toEqual({ ok: false, error })
  })
})

describe('who may open and fill an inspection', () => {
  const booked = { inspectorId: 'insp', status: 'SCHEDULED' as const }

  it('managers open every inspection but never fill one', () => {
    const manager = viewer('LIEGENSCHAFTEN')
    expect(mayOpenInspection(manager, { inspectorId: null, status: 'TO_SCHEDULE' })).toBe(true)
    expect(mayFillInspection(manager, booked)).toBe(false)
  })

  it('an inspector opens and fills only their own booked visit', () => {
    const me = viewer('INSPEKTION', {}, 'insp')
    const other = viewer('INSPEKTION', {}, 'someone-else')
    expect(mayOpenInspection(me, booked)).toBe(true)
    expect(mayFillInspection(me, booked)).toBe(true)
    expect(mayOpenInspection(other, booked)).toBe(false)
    expect(mayFillInspection(other, booked)).toBe(false)
  })

  it('an inspector sees neither a visit still being planned nor a cancelled one', () => {
    const me = viewer('INSPEKTION', {}, 'insp')
    expect(mayOpenInspection(me, { inspectorId: 'insp', status: 'TO_SCHEDULE' })).toBe(false)
    expect(mayOpenInspection(me, { inspectorId: 'insp', status: 'CANCELLED' })).toBe(false)
    expect(mayOpenInspection(me, { inspectorId: 'insp', status: 'DONE' })).toBe(true)
    expect(mayFillInspection(me, { inspectorId: 'insp', status: 'DONE' })).toBe(false)
  })

  it('no care role opens an inspection, however wide its reach', () => {
    expect(mayOpenInspection(viewer('JOBCOACH'), booked)).toBe(false)
    expect(mayOpenInspection(viewer('SOZIALARBEIT'), booked)).toBe(false)
    // ALL_DOMAINS works every seat, so it may MANAGE — but it never fills.
    const wide = viewer('BETREUUNG', { scope: 'ALL_DOMAINS' })
    expect(mayFillInspection({ ...wide, id: 'insp' }, booked)).toBe(false)
  })
})

describe('findings', () => {
  it('accepts a list and defaults the category', () => {
    expect(parseFindings([{ description: ' Fleck ', needsRepair: false }])).toEqual([
      { description: 'Fleck', location: null, needsRepair: false, category: 'OTHER' },
    ])
  })

  it.each([
    ['not a list', { description: 'x', needsRepair: true }],
    ['empty text', [{ description: '  ', needsRepair: true }]],
    ['unknown category', [{ description: 'x', needsRepair: true, category: 'MAGIC' }]],
    [
      'extra key (no resident can ride along)',
      [{ description: 'x', needsRepair: true, residentId: 'r1' }],
    ],
    [
      'too many',
      Array.from({ length: MAX_FINDINGS + 1 }, () => ({ description: 'x', needsRepair: false })),
    ],
  ])('refuses %s', (_label, raw) => {
    expect(parseFindings(raw)).toBeNull()
  })

  it('a repair is reported as the inspection, never as a resident', () => {
    const repair = maintenanceFromFinding(
      {
        description: 'Steckdose locker\nim Zimmer',
        location: 'Zimmer 2',
        needsRepair: true,
        category: 'ELECTRICAL',
      },
      { id: 'i1', housingUnitId: 'u1', spotId: null, kindLabel: 'Elektrokontrolle' },
    )
    expect(repair).toMatchObject({
      housingUnitId: 'u1',
      category: 'ELECTRICAL',
      title: 'Steckdose locker',
      status: 'OPEN',
      reporterName: 'Elektrokontrolle (Inspektion i1)',
    })
    expect(repair).not.toHaveProperty('reportedById')
  })

  it('shortens a long first line for the title', () => {
    const repair = maintenanceFromFinding(
      { description: 'x'.repeat(200), location: null, needsRepair: true, category: 'OTHER' },
      { id: 'i1', housingUnitId: 'u1', spotId: null, kindLabel: 'K' },
    )
    expect(repair.title.length).toBeLessThanOrEqual(80)
    expect(repair.title.endsWith('…')).toBe(true)
  })
})

describe('periodicDueList', () => {
  const now = new Date('2026-12-07T00:00:00Z')
  const intervals = { PERIODIC_ELECTRICAL: 60, PERIODIC_FIRE_SAFETY: 12, PERIODIC_GENERAL: 12 }

  it('lists a never-inspected unit as overdue for every periodic kind', () => {
    const due = periodicDueList({ unitIds: ['u1'], inspections: [], now, intervals })
    expect(due.map((d) => d.kind).sort()).toEqual([
      'PERIODIC_ELECTRICAL',
      'PERIODIC_FIRE_SAFETY',
      'PERIODIC_GENERAL',
    ])
    expect(due.every((d) => d.overdue && d.dueAt === null)).toBe(true)
  })

  it('counts from the LAST done visit and hides what is not due soon', () => {
    const due = periodicDueList({
      unitIds: ['u1'],
      now,
      intervals,
      dueSoonDays: 60,
      inspections: [
        // Fire safety: done 13 months ago → overdue.
        {
          housingUnitId: 'u1',
          kind: 'PERIODIC_FIRE_SAFETY',
          status: 'DONE',
          completedAt: new Date('2025-11-01T00:00:00Z'),
        },
        // General: an older and a recent one — the recent one counts → not due.
        {
          housingUnitId: 'u1',
          kind: 'PERIODIC_GENERAL',
          status: 'DONE',
          completedAt: new Date('2024-01-01T00:00:00Z'),
        },
        {
          housingUnitId: 'u1',
          kind: 'PERIODIC_GENERAL',
          status: 'DONE',
          completedAt: new Date('2026-09-01T00:00:00Z'),
        },
        // Electrical: due in a month → due soon, not overdue.
        {
          housingUnitId: 'u1',
          kind: 'PERIODIC_ELECTRICAL',
          status: 'DONE',
          completedAt: new Date('2022-01-07T00:00:00Z'),
        },
      ],
    })
    expect(due.map((d) => [d.kind, d.overdue])).toEqual([
      ['PERIODIC_FIRE_SAFETY', true],
      ['PERIODIC_ELECTRICAL', false],
    ])
  })

  it('skips a kind that already has an open inspection', () => {
    const due = periodicDueList({
      unitIds: ['u1'],
      now,
      intervals,
      inspections: [
        { housingUnitId: 'u1', kind: 'PERIODIC_GENERAL', status: 'TO_SCHEDULE', completedAt: null },
      ],
    })
    expect(due.map((d) => d.kind)).not.toContain('PERIODIC_GENERAL')
  })

  it('a cancelled visit neither counts as done nor blocks', () => {
    const due = periodicDueList({
      unitIds: ['u1'],
      now,
      intervals,
      inspections: [
        { housingUnitId: 'u1', kind: 'PERIODIC_GENERAL', status: 'CANCELLED', completedAt: null },
      ],
    })
    expect(due.find((d) => d.kind === 'PERIODIC_GENERAL')?.overdue).toBe(true)
  })
})

describe('upcomingVisits — what the household is told', () => {
  const now = new Date('2026-12-07T10:00:00Z')
  it('shows booked visits that are not over, nothing else', () => {
    const rows = [
      { id: 'a', status: 'SCHEDULED' as const, scheduledUntil: new Date('2026-12-08T10:00:00Z') },
      { id: 'b', status: 'SCHEDULED' as const, scheduledUntil: new Date('2026-12-07T09:00:00Z') },
      { id: 'c', status: 'CANCELLED' as const, scheduledUntil: new Date('2026-12-08T10:00:00Z') },
      { id: 'd', status: 'DONE' as const, scheduledUntil: new Date('2026-12-08T10:00:00Z') },
      { id: 'e', status: 'SCHEDULED' as const, scheduledUntil: null },
    ]
    expect(upcomingVisits(rows, now).map((r) => r.id)).toEqual(['a'])
  })
})
