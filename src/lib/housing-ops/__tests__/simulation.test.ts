import { describe, expect, it } from 'vitest'
import { parseAnswers, surveyQuestionsSchema } from '@/lib/surveys/questions'
import { isMoveInItemId } from '@/lib/config/move-in'
import { parseFindings } from '../inspections'
import { buildSimulatedInspections, buildSimulatedMoveInTicks, seededRandom } from '../simulation'

const now = new Date('2026-12-07T12:00:00Z')
const DAY = 86_400_000
const input = {
  units: Array.from({ length: 12 }, (_, i) => ({ id: `unit-${i}` })),
  users: [
    { id: 'insp-1', role: 'INSPEKTION' },
    { id: 'lieg-1', role: 'LIEGENSCHAFTEN' },
  ],
  placements: [
    { id: 'p-new', startDate: new Date(now.getTime() - 5 * DAY) },
    { id: 'p-old', startDate: new Date(now.getTime() - 90 * DAY) },
  ],
  now,
  seed: 42,
}

describe('simulated housing operations', () => {
  it('is deterministic for a seed', () => {
    expect(buildSimulatedInspections(input)).toEqual(buildSimulatedInspections(input))
    expect(seededRandom(1)()).toBe(seededRandom(1)())
  })

  it('gives every unit all its periodic checks, with valid answers and findings', () => {
    const rows = buildSimulatedInspections(input)
    for (const unit of input.units) {
      const done = rows.filter(
        (r) => r.values.housingUnitId === unit.id && r.values.status === 'DONE',
      )
      expect(new Set(done.map((r) => r.values.kind)).size).toBe(3)
    }
    for (const row of rows) {
      expect(surveyQuestionsSchema.safeParse(row.values.questions).success).toBe(true)
      if (row.values.answers) {
        expect(parseAnswers(row.values.questions, row.values.answers).ok).toBe(true)
      }
      expect(parseFindings(row.findings.map(({ repair: _r, ...f }) => f))).not.toBeNull()
      for (const finding of row.findings) expect(Boolean(finding.repair)).toBe(finding.needsRepair)
    }
  })

  it('books upcoming visits in the future, assigned and announced', () => {
    const scheduled = buildSimulatedInspections(input).filter(
      (r) => r.values.status === 'SCHEDULED',
    )
    expect(scheduled.length).toBeGreaterThan(0)
    for (const row of scheduled) {
      expect(row.values.inspectorId).toBe('insp-1')
      expect(row.values.scheduledUntil!.getTime()).toBeGreaterThan(now.getTime())
      expect(row.values.residentsNotifiedAt).not.toBeNull()
    }
  })

  it('books nothing without an inspector', () => {
    const rows = buildSimulatedInspections({
      ...input,
      users: [{ id: 'l', role: 'LIEGENSCHAFTEN' }],
    })
    expect(rows.some((r) => r.values.status === 'SCHEDULED')).toBe(false)
    expect(rows.every((r) => r.values.inspectorId === null)).toBe(true)
  })

  it('ticks checklists of recent placements only, with known items', () => {
    const ticks = buildSimulatedMoveInTicks(input)
    expect(ticks.every((t) => t.placementId === 'p-new')).toBe(true)
    expect(ticks.every((t) => isMoveInItemId(t.item))).toBe(true)
    expect(ticks.every((t) => t.doneAt.getTime() <= now.getTime())).toBe(true)
  })
})
