'use client'

import { useState } from 'react'
import { ChipGroup } from '@bitbaum/whenkit/react'
import type { Frequency, Weekday } from '@/lib/chores/engine'

export interface FrequencyPickerLabels {
  label: string
  hint: string
  kinds: Record<'none' | Frequency['kind'], string>
  times: string
  every: string
  days: string
  /** Monday-first, in the reader's language. */
  weekdays: { day: Weekday; name: string }[]
}

type Kind = 'none' | Frequency['kind']

const TIMES = [1, 2, 3, 4, 5, 6, 7]
const EVERY = [2, 3, 4, 5, 7, 10, 14]

/**
 * How often a standing task comes round, picked without typing: chips for the
 * kind and the count, toggles for weekdays (whenkit's ChipGroup is a single
 * choice; weekdays are several). Words come in as `labels`, so the portal
 * passes its translation and staff the German — the picker itself has none.
 *
 * With `name`, the value is also posted as JSON in a hidden field, so a plain
 * FormData submit carries it.
 */
export function FrequencyPicker({
  labels,
  value,
  onChange,
  name,
  today,
}: {
  labels: FrequencyPickerLabels
  value: Frequency | null
  onChange: (value: Frequency | null) => void
  name?: string
  /** `YYYY-MM-DD` — the anchor of an "every N days" schedule. */
  today: string
}) {
  const kind: Kind = value?.kind ?? 'none'
  // Remember the last weekdays/count so switching kind back does not lose them.
  const [lastDays, setLastDays] = useState<Weekday[]>(
    value?.kind === 'weekdays' ? value.days : [2, 5],
  )

  function pickKind(next: Kind) {
    switch (next) {
      case 'none':
        return onChange(null)
      case 'perWeek':
        return onChange({ kind: 'perWeek', times: 1 })
      case 'perMonth':
        return onChange({ kind: 'perMonth', times: 1 })
      case 'weekdays':
        return onChange({ kind: 'weekdays', days: lastDays })
      case 'everyNDays':
        return onChange({ kind: 'everyNDays', every: 3, anchor: today })
    }
  }

  function toggleDay(day: Weekday) {
    if (value?.kind !== 'weekdays') return
    const days = value.days.includes(day)
      ? value.days.filter((d) => d !== day)
      : [...value.days, day].sort((a, b) => a - b)
    if (days.length === 0) return // at least one day; "none" is its own choice
    setLastDays(days)
    onChange({ kind: 'weekdays', days })
  }

  const kinds: Kind[] = ['none', 'perWeek', 'weekdays', 'everyNDays', 'perMonth']

  return (
    <div className="space-y-3">
      <ChipGroup
        label={labels.label}
        options={kinds.map((k) => ({ value: k, label: labels.kinds[k] }))}
        value={kind}
        onChange={pickKind}
      />

      {(value?.kind === 'perWeek' || value?.kind === 'perMonth') && (
        <ChipGroup
          label={labels.times}
          options={TIMES.map((n) => ({ value: n, label: `${n}×` }))}
          value={value.times}
          onChange={(times) => onChange({ ...value, times })}
        />
      )}

      {value?.kind === 'everyNDays' && (
        <ChipGroup
          label={labels.every}
          options={EVERY.map((n) => ({ value: n, label: String(n) }))}
          value={value.every}
          onChange={(every) => onChange({ ...value, every })}
        />
      )}

      {value?.kind === 'weekdays' && (
        <fieldset>
          <legend className="text-sm font-medium text-ui-muted mb-1">{labels.days}</legend>
          <div className="flex flex-wrap gap-2">
            {labels.weekdays.map(({ day, name: dayName }) => {
              const on = value.days.includes(day)
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDay(day)}
                  className={`min-h-[44px] min-w-[44px] px-3 rounded-lg text-sm font-medium border-2 transition-colors ${
                    on
                      ? 'bg-brand-primary/10 text-brand-primary border-brand-primary'
                      : 'bg-ui-subtle text-ui-muted border-transparent'
                  }`}
                >
                  {dayName}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {value && <p className="text-xs text-ui-muted">{labels.hint}</p>}
      {name && <input type="hidden" name={name} value={value ? JSON.stringify(value) : ''} />}
    </div>
  )
}
