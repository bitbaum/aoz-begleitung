/**
 * Invented housing-operations rows for the simulation — pure row building,
 * no database. `scripts/db/simulation/housing-ops.ts` inserts what this
 * returns. Deterministic for a seed, so a simulated world is reproducible.
 *
 * Only ever handed SIMULATED units, residents and users; it never reads or
 * invents a person — inspections are about rooms, and checklist ticks only
 * point at placements the caller passes in.
 */

import {
  INSPECTION_KIND_LABELS,
  PERIODIC_INSPECTION_KINDS,
  type InspectionKindId,
} from '@/lib/config/inspections'
import { MOVE_IN_ITEM_IDS, type MoveInItemId } from '@/lib/config/move-in'
import { choicesOf, type SurveyAnswers, type SurveyQuestion } from '@/lib/surveys/questions'
import {
  defaultFindingCategory,
  maintenanceFromFinding,
  newInspectionValues,
  type Finding,
} from './inspections'

/** mulberry32 — small, seedable, good enough for invented data. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)]
}

const DAY = 86_400_000

const INVENTED_FINDINGS: readonly { description: string; location: string; repair: boolean }[] = [
  { description: 'Steckdose neben dem Fenster locker', location: 'Zimmer 2', repair: true },
  { description: 'Silikonfuge an der Dusche schimmlig', location: 'Bad', repair: true },
  { description: 'Storen klemmt beim Hochziehen', location: 'Wohnzimmer', repair: true },
  { description: 'Leichte Kratzer am Boden', location: 'Zimmer 1', repair: false },
  { description: 'Rauchmelder piepst — Batterie schwach', location: 'Gang', repair: true },
  { description: 'Wand bei der Tür etwas verschmutzt', location: 'Küche', repair: false },
]

/** A plausible, valid answer set for a checklist: mostly fine, sometimes not. */
/** `usual` is how often the first answer («in Ordnung») is given: most homes are fine, opinions differ. */
export function inventAnswers(
  questions: readonly SurveyQuestion[],
  rand: () => number,
  usual = 0.75,
) {
  const answers: SurveyAnswers = {}
  for (const question of questions) {
    if (question.type === 'text') {
      if (rand() < 0.3) answers[question.id] = 'Ohne besondere Bemerkungen.'
      continue
    }
    const choices = choicesOf(question)
    const choice = rand() < usual ? choices[0] : pick(rand, choices)
    answers[question.id] = question.type === 'multi' ? { selected: [choice.id] } : choice.id
  }
  return answers
}

export interface SimulatedRepair extends Omit<ReturnType<typeof maintenanceFromFinding>, 'status'> {
  createdAt: Date
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED'
  assignedTo: string | null
  assignedAt: Date | null
  startedAt: Date | null
  completedAt: Date | null
  resolution: string | null
}

/** Every fourth repair is new, the next one under way, the rest long done. */
function repairOf(
  finding: Finding,
  unitId: string,
  kind: InspectionKindId,
  n: number,
  foundAt: Date,
): SimulatedRepair {
  const status = n % 4 === 0 ? 'OPEN' : n % 4 === 1 ? 'IN_PROGRESS' : 'COMPLETED'
  const after = (days: number) => new Date(foundAt.getTime() + days * DAY)
  return {
    ...maintenanceFromFinding(finding, {
      id: 'simulated',
      housingUnitId: unitId,
      spotId: null,
      kindLabel: INSPECTION_KIND_LABELS[kind],
    }),
    reporterName: INSPECTION_KIND_LABELS[kind],
    createdAt: foundAt,
    status,
    assignedTo: status === 'OPEN' ? null : 'Hausdienst',
    assignedAt: status === 'OPEN' ? null : after(1),
    startedAt: status === 'OPEN' ? null : after(3),
    completedAt: status === 'COMPLETED' ? after(6) : null,
    resolution: status === 'COMPLETED' ? 'Repariert und geprüft.' : null,
  }
}

export interface SimulatedInspection {
  values: Omit<ReturnType<typeof newInspectionValues>, 'status'> & {
    status: 'TO_SCHEDULE' | 'SCHEDULED' | 'DONE'
    inspectorId: string | null
    scheduledFor: Date | null
    scheduledUntil: Date | null
    scheduledById: string | null
    scheduledAt: Date | null
    residentsNotifiedAt: Date | null
    answers: SurveyAnswers | null
    summary: string | null
    completedAt: Date | null
  }
  findings: (Finding & { repair: SimulatedRepair | null })[]
}

export interface SimulationInput {
  units: readonly { id: string }[]
  users: readonly { id: string; role: string }[]
  /** Active placements of simulated residents, for move-in checklists. */
  placements: readonly { id: string; startDate: Date }[]
  now: Date
  seed?: number
}

/**
 * Per unit: a periodic check done last year (with findings now and then), and
 * for some units a booked visit next week or a move-out still to schedule.
 */
export function buildSimulatedInspections(input: SimulationInput): SimulatedInspection[] {
  const rand = seededRandom(input.seed ?? 7)
  const inspectors = input.users.filter((u) => u.role === 'INSPEKTION').map((u) => u.id)
  const manager =
    input.users.find((u) => u.role === 'LIEGENSCHAFTEN')?.id ??
    input.users.find((u) => u.role === 'ADMIN')?.id ??
    null
  const rows: SimulatedInspection[] = []
  let repairs = 0

  for (const [unitIndex, unit] of input.units.entries()) {
    // A periodic check, done some months ago.
    const kind: InspectionKindId = pick(rand, PERIODIC_INSPECTION_KINDS)
    let doneAt = new Date(input.now.getTime() - Math.floor(60 + rand() * 240) * DAY)
    doneAt.setUTCHours(9 + (rows.length % 6), 0, 0, 0)
    const base = newInspectionValues({ kind, housingUnitId: unit.id, createdById: manager })
    const findings: SimulatedInspection['findings'] = []
    if (rand() < 0.5) {
      const invented = pick(rand, INVENTED_FINDINGS)
      const finding: Finding = {
        description: invented.description,
        location: invented.location,
        needsRepair: invented.repair,
        category: defaultFindingCategory(kind),
      }
      // What is still open was found lately; what was found long ago is repaired.
      const n = finding.needsRepair ? repairs++ : null
      if (n !== null && n % 4 < 2)
        doneAt = new Date(input.now.getTime() - (n % 4 === 0 ? 2 + n : 9 + n) * DAY)
      findings.push({
        ...finding,
        repair: n === null ? null : repairOf(finding, unit.id, kind, n, doneAt),
      })
    }
    const inspectorId = inspectors.length > 0 ? pick(rand, inspectors) : null
    rows.push({
      values: {
        ...base,
        status: 'DONE',
        inspectorId,
        scheduledFor: new Date(doneAt.getTime() - 2 * 3_600_000),
        scheduledUntil: doneAt,
        scheduledById: manager,
        scheduledAt: new Date(doneAt.getTime() - 14 * DAY),
        residentsNotifiedAt: new Date(doneAt.getTime() - 14 * DAY),
        answers: inventAnswers(base.questions, rand),
        summary: findings.length > 0 ? null : 'Wohnung in gutem Zustand.',
        completedAt: doneAt,
      },
      findings,
    })

    // Next week's booked visit, for some units, when there is an inspector.
    if (inspectorId && rand() < 0.35) {
      const day = new Date(input.now.getTime() + Math.floor(2 + rand() * 10) * DAY)
      day.setUTCHours(7 + Math.floor(rand() * 6), 0, 0, 0)
      const upcoming = newInspectionValues({
        kind: pick(rand, PERIODIC_INSPECTION_KINDS),
        housingUnitId: unit.id,
        createdById: manager,
      })
      rows.push({
        values: {
          ...upcoming,
          status: 'SCHEDULED',
          inspectorId,
          scheduledFor: day,
          scheduledUntil: new Date(day.getTime() + 2 * 3_600_000),
          scheduledById: manager,
          scheduledAt: input.now,
          residentsNotifiedAt: input.now,
          answers: null,
          summary: null,
          completedAt: null,
        },
        findings: [],
      })
    } else if (rand() < 0.25) {
      // A room freed recently, its inspection still to plan.
      const open = newInspectionValues({
        kind: 'MOVE_OUT',
        housingUnitId: unit.id,
        createdById: manager,
      })
      rows.push({
        values: {
          ...open,
          status: 'TO_SCHEDULE',
          inspectorId: null,
          scheduledFor: null,
          scheduledUntil: null,
          scheduledById: null,
          scheduledAt: null,
          residentsNotifiedAt: null,
          answers: null,
          summary: null,
          completedAt: null,
        },
        findings: [],
      })
    }

    // The other periodic checks, done too. Now and then one is overdue.
    for (const [n, other] of PERIODIC_INSPECTION_KINDS.filter((k) => k !== kind).entries()) {
      const daysAgo = unitIndex % 10 === 9 && n === 1 ? 380 : 40 + ((unitIndex * 37 + n * 53) % 260)
      const at = new Date(input.now.getTime() - daysAgo * DAY)
      at.setUTCHours(9 + (unitIndex % 6), 0, 0, 0)
      const check = newInspectionValues({
        kind: other,
        housingUnitId: unit.id,
        createdById: manager,
      })
      rows.push({
        values: {
          ...check,
          status: 'DONE',
          inspectorId,
          scheduledFor: new Date(at.getTime() - 2 * 3_600_000),
          scheduledUntil: at,
          scheduledById: manager,
          scheduledAt: new Date(at.getTime() - 14 * DAY),
          residentsNotifiedAt: new Date(at.getTime() - 14 * DAY),
          answers: inventAnswers(check.questions, rand),
          summary: 'Wohnung in gutem Zustand.',
          completedAt: at,
        },
        findings: [],
      })
    }
  }
  return rows
}

/** Ticks for the move-in checklists of recent placements: some done, some not yet. */
export function buildSimulatedMoveInTicks(
  input: SimulationInput,
): { placementId: string; item: MoveInItemId; doneAt: Date; doneById: string | null }[] {
  const rand = seededRandom((input.seed ?? 7) + 1)
  const staff =
    input.users.find((u) => u.role === 'LIEGENSCHAFTEN')?.id ??
    input.users.find((u) => u.role === 'BETREUUNG')?.id ??
    null
  const ticks: ReturnType<typeof buildSimulatedMoveInTicks> = []
  for (const placement of input.placements) {
    const age = input.now.getTime() - placement.startDate.getTime()
    if (age < 0 || age > 30 * DAY) continue
    for (const item of MOVE_IN_ITEM_IDS) {
      if (rand() < 0.55) {
        const offset = Math.floor(rand() * Math.max(1, age / DAY)) * DAY
        ticks.push({
          placementId: placement.id,
          item,
          doneAt: new Date(placement.startDate.getTime() + offset),
          doneById: staff,
        })
      }
    }
  }
  return ticks
}
