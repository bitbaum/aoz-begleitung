/**
 * Inspection rules — pure: no database, no session. Every decision the actions
 * take is made here so it can be tested without either.
 */

import { z } from 'zod'
import {
  FINDING_TEXT_MAX,
  MAX_FINDINGS,
  MAX_INSPECTION_WINDOW_HOURS,
  PERIODIC_DUE_SOON_DAYS,
  PERIODIC_INSPECTION_KINDS,
  PERIODIC_INTERVAL_MONTHS,
  templateFor,
  type InspectionKindId,
  type InspectionStatusId,
  type PeriodicInspectionKind,
} from '@/lib/config/inspections'
import { surveyQuestionsSchema, type SurveyQuestion } from '@/lib/surveys/questions'
import { CONTRACTOR_ROLE, hasPermission, type StaffCapabilities } from '@/lib/auth/role-policy'
import { fromDatetimeLocalInput } from '@/lib/utils/local-time'

// =============================================================================
// Creating
// =============================================================================

export interface NewInspection {
  housingUnitId: string
  spotId: string | null
  sourcePlacementId: string | null
  kind: InspectionKindId
  status: 'TO_SCHEDULE'
  templateId: string
  questions: SurveyQuestion[]
  createdById: string | null
}

/** The row for a new inspection: the kind's template, snapshotted. */
export function newInspectionValues(input: {
  kind: InspectionKindId
  housingUnitId: string
  spotId?: string | null
  sourcePlacementId?: string | null
  createdById?: string | null
}): NewInspection {
  const template = templateFor(input.kind)
  return {
    housingUnitId: input.housingUnitId,
    spotId: input.spotId ?? null,
    sourcePlacementId: input.sourcePlacementId ?? null,
    kind: input.kind,
    status: 'TO_SCHEDULE',
    templateId: template.id,
    // A copy, so a later in-memory edit of the config can never reach a row.
    questions: structuredClone(template.questions),
    createdById: input.createdById ?? null,
  }
}

/**
 * The move-out inspection a vacated room needs. Opened by ending OR
 * transferring a placement; keyed on the placement so a retry opens nothing new.
 */
export function moveOutInspectionValues(
  ended: { id: string; housingUnitId: string; spotId: string | null },
  actorId: string | null,
): NewInspection {
  return newInspectionValues({
    kind: 'MOVE_OUT',
    housingUnitId: ended.housingUnitId,
    spotId: ended.spotId,
    sourcePlacementId: ended.id,
    createdById: actorId,
  })
}

/** Reads a stored snapshot; null if the row was tampered with or is from nowhere. */
export function storedQuestions(raw: unknown): SurveyQuestion[] | null {
  const parsed = surveyQuestionsSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

// =============================================================================
// Status
// =============================================================================

const OPEN: readonly InspectionStatusId[] = ['TO_SCHEDULE', 'SCHEDULED']

export function isOpenInspection(status: InspectionStatusId): boolean {
  return OPEN.includes(status)
}

/** Scheduling (or re-scheduling) is possible while nothing has been submitted. */
export const canSchedule = isOpenInspection
export const canCancel = isOpenInspection

/** Only a booked visit can be filled in. */
export function canSubmit(status: InspectionStatusId): boolean {
  return status === 'SCHEDULED'
}

// =============================================================================
// Scheduling
// =============================================================================

export type ScheduleWindow =
  | { ok: true; from: Date; until: Date }
  | { ok: false; error: 'invalid' | 'order' | 'past' | 'tooLong' }

/** Read the two datetime-local fields (Zurich wall clock) into a visit window. */
export function parseScheduleWindow(fromRaw: string, untilRaw: string, now: Date): ScheduleWindow {
  const from = fromDatetimeLocalInput(fromRaw)
  const until = fromDatetimeLocalInput(untilRaw)
  if (!from || !until) return { ok: false, error: 'invalid' }
  if (until.getTime() <= from.getTime()) return { ok: false, error: 'order' }
  if (until.getTime() <= now.getTime()) return { ok: false, error: 'past' }
  if (until.getTime() - from.getTime() > MAX_INSPECTION_WINDOW_HOURS * 3_600_000) {
    return { ok: false, error: 'tooLong' }
  }
  return { ok: true, from, until }
}

export const SCHEDULE_ERROR_TEXT: Record<Exclude<ScheduleWindow, { ok: true }>['error'], string> = {
  invalid: 'Bitte Beginn und Ende angeben.',
  order: 'Das Ende muss nach dem Beginn liegen.',
  past: 'Der Termin liegt in der Vergangenheit.',
  tooLong: `Ein Termin darf höchstens ${MAX_INSPECTION_WINDOW_HOURS} Stunden dauern.`,
}

// =============================================================================
// Who may open what
// =============================================================================

export interface InspectionAccessRow {
  inspectorId: string | null
  status: InspectionStatusId
}

/**
 * Whether this viewer may open this inspection.
 *
 * Managers see every inspection. An inspector sees one only while it is
 * assigned to THEM and booked or done — never one still being planned, and
 * never one cancelled (a cancelled visit is not theirs to keep looking at).
 */
export function mayOpenInspection(
  viewer: StaffCapabilities & { id: string },
  row: InspectionAccessRow,
): boolean {
  if (hasPermission(viewer, 'inspections:manage')) return true
  if (viewer.role !== CONTRACTOR_ROLE) return false
  if (!hasPermission(viewer, 'inspections:assigned')) return false
  return row.inspectorId === viewer.id && (row.status === 'SCHEDULED' || row.status === 'DONE')
}

/** Only the assigned inspector submits — a manager reviews, never fills in. */
export function mayFillInspection(
  viewer: StaffCapabilities & { id: string },
  row: InspectionAccessRow,
): boolean {
  return (
    viewer.role === CONTRACTOR_ROLE &&
    hasPermission(viewer, 'inspections:assigned') &&
    row.inspectorId === viewer.id &&
    canSubmit(row.status)
  )
}

// =============================================================================
// Findings
// =============================================================================

/**
 * The maintenance categories, restated for validation. Kept equal to the
 * `MaintenanceCategory` enum by `housing-ops.test.ts`.
 */
export const FINDING_CATEGORIES = [
  'PLUMBING',
  'ELECTRICAL',
  'HEATING_COOLING',
  'APPLIANCE',
  'STRUCTURAL',
  'PEST_CONTROL',
  'SECURITY',
  'CLEANING',
  'EXTERIOR',
  'OTHER',
] as const
export type FindingCategory = (typeof FINDING_CATEGORIES)[number]

const findingSchema = z
  .object({
    description: z.string().trim().min(1).max(FINDING_TEXT_MAX),
    location: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((v) => (v ? v : null)),
    needsRepair: z.boolean(),
    category: z.enum(FINDING_CATEGORIES).default('OTHER'),
  })
  .strict()

export type Finding = z.output<typeof findingSchema>

export const findingsSchema = z.array(findingSchema).max(MAX_FINDINGS)

export function parseFindings(raw: unknown): Finding[] | null {
  const parsed = findingsSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

/** The default category an inspection of this kind files its repairs under. */
export function defaultFindingCategory(kind: InspectionKindId): FindingCategory {
  if (kind === 'PERIODIC_ELECTRICAL') return 'ELECTRICAL'
  if (kind === 'PERIODIC_FIRE_SAFETY') return 'SECURITY'
  return 'OTHER'
}

const TITLE_MAX = 80

/**
 * The MaintenanceRequest a finding marked "needs repair" opens. Reported as
 * the inspection, never as a resident: nobody living there reported it.
 */
export function maintenanceFromFinding(
  finding: Finding,
  inspection: { id: string; housingUnitId: string; spotId: string | null; kindLabel: string },
) {
  const head = finding.description.split('\n')[0]
  const title =
    head.length > TITLE_MAX ? `${head.slice(0, TITLE_MAX - 1).trimEnd()}…` : head || 'Befund'
  return {
    housingUnitId: inspection.housingUnitId,
    spotId: inspection.spotId,
    category: finding.category,
    priority: 'NORMAL' as const,
    title,
    description: finding.description,
    location: finding.location,
    reporterName: `${inspection.kindLabel} (Inspektion ${inspection.id})`,
    status: 'OPEN' as const,
  }
}

// =============================================================================
// Periodic: what is due
// =============================================================================

export interface PeriodicDue {
  housingUnitId: string
  kind: PeriodicInspectionKind
  /** Last DONE visit of this kind, null if the unit has never had one. */
  lastDoneAt: Date | null
  /** Null when never inspected: due now. */
  dueAt: Date | null
  overdue: boolean
}

function addMonths(date: Date, months: number): Date {
  const next = new Date(date.getTime())
  next.setUTCMonth(next.getUTCMonth() + months)
  return next
}

/**
 * Every (unit, periodic kind) that is due within PERIODIC_DUE_SOON_DAYS and
 * has no open inspection already — the housing manager's "fällig" list.
 */
export function periodicDueList(input: {
  unitIds: readonly string[]
  /** All DONE and open inspections of periodic kinds, any unit. */
  inspections: readonly {
    housingUnitId: string
    kind: InspectionKindId
    status: InspectionStatusId
    completedAt: Date | null
  }[]
  now: Date
  /** Only these; every periodic kind otherwise. */
  kinds?: readonly PeriodicInspectionKind[]
  intervals?: Record<PeriodicInspectionKind, number>
  dueSoonDays?: number
}): PeriodicDue[] {
  const intervals = input.intervals ?? PERIODIC_INTERVAL_MONTHS
  const horizon = input.now.getTime() + (input.dueSoonDays ?? PERIODIC_DUE_SOON_DAYS) * 86_400_000
  const key = (unit: string, kind: string) => `${unit}|${kind}`

  const lastDone = new Map<string, Date>()
  const open = new Set<string>()
  for (const row of input.inspections) {
    const k = key(row.housingUnitId, row.kind)
    if (isOpenInspection(row.status)) open.add(k)
    if (row.status === 'DONE' && row.completedAt) {
      const prev = lastDone.get(k)
      if (!prev || prev < row.completedAt) lastDone.set(k, row.completedAt)
    }
  }

  const due: PeriodicDue[] = []
  for (const housingUnitId of input.unitIds) {
    for (const kind of input.kinds ?? PERIODIC_INSPECTION_KINDS) {
      const k = key(housingUnitId, kind)
      if (open.has(k)) continue
      const last = lastDone.get(k) ?? null
      const dueAt = last ? addMonths(last, intervals[kind]) : null
      if (dueAt && dueAt.getTime() > horizon) continue
      due.push({
        housingUnitId,
        kind,
        lastDoneAt: last,
        dueAt,
        overdue: !dueAt || dueAt.getTime() <= input.now.getTime(),
      })
    }
  }
  // Never inspected first, then the most overdue.
  return due.sort((a, b) => (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0))
}

// =============================================================================
// Residents: what they are told
// =============================================================================

/**
 * The visits a person living in this unit is told about: booked, not yet over.
 * Read live from the inspection rows — the notice IS the booking, so it can
 * never say a time the booking no longer has, and someone who moves in after
 * the booking still sees it.
 */
export function upcomingVisits<
  T extends { status: InspectionStatusId; scheduledUntil: Date | null },
>(rows: readonly T[], now: Date): T[] {
  return rows.filter(
    (row) =>
      row.status === 'SCHEDULED' &&
      row.scheduledUntil !== null &&
      row.scheduledUntil.getTime() > now.getTime(),
  )
}
