/**
 * How often a standing task comes round, and which days each round covers.
 *
 * A frequency is STRUCTURED, never free text, because the app has to compute
 * from it: "Böden wischen, 2× pro Woche" must turn into two windows a week that
 * somebody can be on the hook for. The old `scheduleHuman` text stays on rows
 * that have it (expand, never contract) — it is shown, never computed from.
 *
 * Every round is a WINDOW of calendar days, `start` to `due` inclusive:
 *
 *   perWeek n     the Monday–Sunday week split into n near-equal windows
 *                 (n = 1: the whole week, due Sunday; n = 2: Mon–Wed, Thu–Sun)
 *   perMonth n    the calendar month split the same way
 *   weekdays      one single-day window on each named weekday ("Di und Fr")
 *   everyNDays    back-to-back windows of n days, counted from an anchor day
 *
 * Windows of one frequency never overlap and leave no gaps (weekdays aside,
 * where the gaps ARE the schedule), so "the window containing day d" is always
 * well defined and the next window always starts the day after the last one.
 *
 * Days are `YYYY-MM-DD` strings (whenkit's `ISODate`): a calendar day where the
 * flat is, never an instant, so daylight-saving changes cannot move a due date.
 */
import { addDays, daysBetween, isISODate, weekday, type ISODate } from '@bitbaum/whenkit'

export type { ISODate }

/** 0 = Sunday … 6 = Saturday — `Date#getDay` and whenkit's convention. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type Frequency =
  | { kind: 'perWeek'; times: number }
  | { kind: 'perMonth'; times: number }
  | { kind: 'weekdays'; days: Weekday[] }
  | { kind: 'everyNDays'; every: number; anchor: ISODate }

export interface Window {
  /** First day the round may be done. */
  start: ISODate
  /** Last day — the due date. */
  due: ISODate
}

/** Bounds a person can still reason about; anything beyond is a typo. */
export const FREQUENCY_LIMITS = {
  perWeek: { min: 1, max: 7 },
  perMonth: { min: 1, max: 15 },
  everyNDays: { min: 1, max: 90 },
} as const

function intIn(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : null
}

/**
 * The one gate every stored or posted frequency passes. Returns a normalised
 * copy (weekdays sorted and de-duplicated) or null for anything malformed —
 * a bad frequency must read as "no schedule", never throw on a page render.
 */
export function parseFrequency(value: unknown): Frequency | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  switch (raw.kind) {
    case 'perWeek': {
      const times = intIn(raw.times, FREQUENCY_LIMITS.perWeek.min, FREQUENCY_LIMITS.perWeek.max)
      return times === null ? null : { kind: 'perWeek', times }
    }
    case 'perMonth': {
      const times = intIn(raw.times, FREQUENCY_LIMITS.perMonth.min, FREQUENCY_LIMITS.perMonth.max)
      return times === null ? null : { kind: 'perMonth', times }
    }
    case 'weekdays': {
      if (!Array.isArray(raw.days)) return null
      const days = [...new Set(raw.days)]
      if (days.length === 0 || days.some((day) => intIn(day, 0, 6) === null)) return null
      return { kind: 'weekdays', days: (days as Weekday[]).sort((a, b) => a - b) }
    }
    case 'everyNDays': {
      const every = intIn(
        raw.every,
        FREQUENCY_LIMITS.everyNDays.min,
        FREQUENCY_LIMITS.everyNDays.max,
      )
      if (every === null || !isISODate(raw.anchor)) return null
      return { kind: 'everyNDays', every, anchor: raw.anchor }
    }
    default:
      return null
  }
}

/** Rounds per week, roughly — what a frequency "weighs" for the summary line. */
export function roundsPerWeek(frequency: Frequency): number {
  switch (frequency.kind) {
    case 'perWeek':
      return frequency.times
    case 'perMonth':
      return (frequency.times * 12) / 52
    case 'weekdays':
      return frequency.days.length
    case 'everyNDays':
      return 7 / frequency.every
  }
}

/** Monday of the ISO week `date` is in. */
export function mondayOf(date: ISODate): ISODate {
  return addDays(date, -((weekday(date) + 6) % 7))
}

function daysInMonth(date: ISODate): number {
  const [year, month] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/**
 * Split `length` days starting at `first` into `parts` near-equal windows and
 * return the one containing `date`. Boundaries are floor(i·length/parts), so
 * the split is the same every week and every month of the same length.
 */
function splitWindow(first: ISODate, length: number, parts: number, date: ISODate): Window {
  const offset = daysBetween(first, date)
  const count = Math.min(parts, length)
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * length) / count)
    const to = Math.floor(((i + 1) * length) / count) - 1
    if (offset >= from && offset <= to) {
      return { start: addDays(first, from), due: addDays(first, to) }
    }
  }
  // Unreachable for a date inside [first, first + length).
  return { start: date, due: date }
}

/**
 * The window that contains `date`. For `weekdays` that is the NEXT scheduled
 * day on or after `date` (the gaps between them belong to no window).
 */
export function windowContaining(frequency: Frequency, date: ISODate): Window {
  switch (frequency.kind) {
    case 'perWeek':
      return splitWindow(mondayOf(date), 7, frequency.times, date)
    case 'perMonth': {
      const first = `${date.slice(0, 8)}01`
      return splitWindow(first, daysInMonth(date), frequency.times, date)
    }
    case 'weekdays': {
      for (let ahead = 0; ahead < 7; ahead++) {
        const day = addDays(date, ahead)
        if (frequency.days.includes(weekday(day) as Weekday)) return { start: day, due: day }
      }
      return { start: date, due: date }
    }
    case 'everyNDays': {
      const k = Math.floor(daysBetween(frequency.anchor, date) / frequency.every)
      const start = addDays(frequency.anchor, k * frequency.every)
      return { start, due: addDays(start, frequency.every - 1) }
    }
  }
}

/**
 * The round to put on someone next: the first window that starts after the
 * previous round's due date AND is not already over. Rounds that passed while
 * nobody was on the hook (a flat that was empty, a task just created) are not
 * conjured up retroactively — that is what "never silently pile up" means.
 *
 * If the frequency changed since `previousDue`, the window containing the
 * candidate day may reach back over a day the old round already covered; its
 * start is clipped so no day is ever covered twice.
 */
export function nextWindow(
  frequency: Frequency,
  previousDue: ISODate | null,
  today: ISODate,
): Window {
  const after = previousDue ? addDays(previousDue, 1) : today
  const from = daysBetween(after, today) > 0 ? today : after
  const window = windowContaining(frequency, from)
  if (previousDue && daysBetween(previousDue, window.start) <= 0) {
    return { start: addDays(previousDue, 1), due: window.due }
  }
  return window
}

/** Every day of a window, start to due. */
export function daysOf(window: Window): ISODate[] {
  const length = daysBetween(window.start, window.due) + 1
  return Array.from({ length: Math.max(0, length) }, (_, i) => addDays(window.start, i))
}
