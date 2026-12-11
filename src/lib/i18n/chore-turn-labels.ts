/**
 * Words for standing tasks: a frequency, a round's days, and WHY it is
 * somebody's turn — in the reader's language. The engine returns data
 * (`Frequency`, `TurnReason`); this is the one place that turns it into a
 * sentence, for the portal (any language) and staff (German, via the `de`
 * translator) alike, so the two can never explain the same turn differently.
 *
 * Days and weekdays come from `Intl` and whenkit's `dayLabel`, never a table.
 */
import { dayLabel, type ISODate } from '@bitbaum/whenkit'
import type { Frequency, TurnReason, Weekday } from '@/lib/chores/engine'
import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'

/** Fill «0», «1» … in a translated string. */
export function fill(text: string, ...values: (string | number)[]): string {
  return values.reduce<string>((out, value, i) => out.split(`«${i}»`).join(String(value)), text)
}

/** Split a translated string around «0», for putting a link where the name goes. */
export function splitAtName(text: string): [string, string] {
  const at = text.indexOf('«0»')
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + 3)]
}

/** Monday-first weekdays, the order a Swiss week is read in. */
export const WEEK_ORDER: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0]

/** "Di", "Tue", "mar." — the locale's own short weekday name. */
export function weekdayName(day: Weekday, intlTag: string): string {
  // 2026-12-06 is a Sunday; day 0..6 counts from there.
  const date = new Date(Date.UTC(2026, 11, 6 + day))
  return new Intl.DateTimeFormat(intlTag, { weekday: 'short', timeZone: 'UTC' }).format(date)
}

function listOf(items: string[], intlTag: string): string {
  try {
    return new Intl.ListFormat(intlTag, { style: 'long', type: 'conjunction' }).format(items)
  } catch {
    return items.join(', ')
  }
}

export function describeFrequency(t: Translator, frequency: Frequency, intlTag: string): string {
  switch (frequency.kind) {
    case 'perWeek':
      return frequency.times === 1
        ? t('chores.freq.weekly')
        : fill(t('chores.freq.perWeek'), frequency.times)
    case 'perMonth':
      return frequency.times === 1
        ? t('chores.freq.monthly')
        : fill(t('chores.freq.perMonth'), frequency.times)
    case 'weekdays': {
      const ordered = WEEK_ORDER.filter((day) => frequency.days.includes(day))
      return fill(
        t('chores.freq.weekdays'),
        listOf(
          ordered.map((day) => weekdayName(day, intlTag)),
          intlTag,
        ),
      )
    }
    case 'everyNDays':
      return frequency.every === 1
        ? t('chores.freq.daily')
        : fill(t('chores.freq.everyNDays'), frequency.every)
  }
}

/** "Mo., 7. Dez." — a calendar day in the reader's language. */
export function dayText(date: ISODate, intlTag: string): string {
  return dayLabel(date, { locale: intlTag }).short
}

/** "bis So., 13. Dez." / "am Di., 8. Dez." / "ab Mo., 14. Dez." / "überfällig seit …". */
export function roundWhenText(
  t: Translator,
  round: { windowStart: ISODate; dueDate: ISODate },
  today: ISODate,
  intlTag: string,
): { text: string; overdue: boolean } {
  if (round.dueDate < today) {
    return { text: fill(t('chores.turnOverdue'), dayText(round.dueDate, intlTag)), overdue: true }
  }
  if (round.windowStart > today) {
    return { text: fill(t('chores.turnFrom'), dayText(round.windowStart, intlTag)), overdue: false }
  }
  const key: MessageKey =
    round.windowStart === round.dueDate ? 'chores.turnDueOn' : 'chores.turnDueBy'
  return { text: fill(t(key), dayText(round.dueDate, intlTag)), overdue: false }
}

/** The WHY behind a turn. Never names or ranks anyone else. */
export function turnReasonText(t: Translator, reason: TurnReason | null): string | null {
  if (!reason) return null
  switch (reason.kind) {
    case 'only':
      return t('chores.why.only')
    case 'behind':
      return t('chores.why.behind')
    case 'leastRecent':
      return t('chores.why.leastRecent')
    case 'swap':
      return t('chores.why.swap')
    case 'exempt':
      return t('chores.why.exempt')
    case 'reassigned':
      return t(
        reason.because === 'left'
          ? 'chores.why.reassignedLeft'
          : reason.because === 'away'
            ? 'chores.why.reassignedAway'
            : 'chores.why.reassignedExcluded',
      )
  }
}

const FIELD_KEYS: Record<string, MessageKey> = {
  title: 'chores.field.title',
  description: 'chores.field.description',
  instructions: 'chores.field.instructions',
  checklist: 'chores.field.checklist',
  category: 'chores.field.category',
  priority: 'chores.field.priority',
  estimatedMinutes: 'chores.field.estimatedMinutes',
  frequency: 'chores.field.frequency',
  excludedResidentIds: 'chores.field.excludedResidentIds',
  graceDays: 'chores.field.graceDays',
}

const CHANGE_KEYS: Record<string, MessageKey> = {
  CREATED: 'chores.change.CREATED',
  EDITED: 'chores.change.EDITED',
  ARCHIVED: 'chores.change.ARCHIVED',
  SWAPPED: 'chores.change.SWAPPED',
  EXEMPTED: 'chores.change.EXEMPTED',
  REASSIGNED: 'chores.change.REASSIGNED',
}

/** "hat geändert: Rhythmus, Dauer" — which fields, not a diff dump. */
export function changeText(t: Translator, kind: string, details: unknown, intlTag: string): string {
  const key = CHANGE_KEYS[kind]
  if (!key) return kind
  if (kind !== 'EDITED') return t(key)
  const fields = details && typeof details === 'object' ? Object.keys(details) : []
  const names = fields.map((field) => (FIELD_KEYS[field] ? t(FIELD_KEYS[field]) : field))
  return fill(t(key), listOf(names, intlTag))
}

const PAUSE_REASON_KEYS: Record<string, MessageKey> = {
  AWAY: 'chores.pauseReason.AWAY',
  ILLNESS: 'chores.pauseReason.ILLNESS',
  EXEMPT: 'chores.pauseReason.EXEMPT',
}

export function pauseReasonText(t: Translator, reason: string): string {
  return t(PAUSE_REASON_KEYS[reason] ?? 'chores.pauseReason.AWAY')
}

const ROUND_STATUS_KEYS: Record<string, MessageKey> = {
  OPEN: 'chores.roundStatus.OPEN',
  DONE: 'chores.roundStatus.DONE',
  MISSED: 'chores.roundStatus.MISSED',
}

export function roundStatusText(t: Translator, status: string): string {
  return t(ROUND_STATUS_KEYS[status] ?? 'chores.roundStatus.OPEN')
}

/** Everything `FrequencyPicker` shows, in one language. */
export function frequencyPickerLabels(t: Translator, intlTag: string) {
  return {
    label: t('chores.freqLabel'),
    hint: t('chores.freqHint'),
    kinds: {
      none: t('chores.freqKind.none'),
      perWeek: t('chores.freqKind.perWeek'),
      perMonth: t('chores.freqKind.perMonth'),
      weekdays: t('chores.freqKind.weekdays'),
      everyNDays: t('chores.freqKind.everyNDays'),
    },
    times: t('chores.freqTimes'),
    every: t('chores.freqEvery'),
    days: t('chores.freqDays'),
    weekdays: WEEK_ORDER.map((day) => ({ day, name: weekdayName(day, intlTag) })),
  }
}
