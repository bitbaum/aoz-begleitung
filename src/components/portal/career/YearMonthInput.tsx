'use client'

import { useId } from 'react'

/**
 * A CV date: a year, and optionally a month. Value is "YYYY" or "YYYY-MM"
 * (or null). Two plain controls rather than a date picker: nobody remembers
 * the day they started a job ten years ago, and a picker would ask for one.
 */
export function YearMonthInput({
  legend,
  value,
  onChange,
  monthLabel,
  yearLabel,
  monthNames,
  unknownMonth,
  invalid,
  disabled,
}: {
  legend: string
  value: string | null
  onChange: (value: string | null) => void
  monthLabel: string
  yearLabel: string
  monthNames: string[]
  unknownMonth: string
  invalid?: boolean
  disabled?: boolean
}) {
  const id = useId()
  const [year = '', month = ''] = (value ?? '').split('-')

  function update(nextYear: string, nextMonth: string) {
    const y = nextYear.replace(/\D/g, '').slice(0, 4)
    if (!y) return onChange(null)
    onChange(nextMonth ? `${y}-${nextMonth}` : y)
  }

  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="label">{legend}</legend>
      <div className="mt-1 flex gap-2">
        <label className="sr-only" htmlFor={`${id}-m`}>
          {monthLabel}
        </label>
        <select
          id={`${id}-m`}
          className="input min-w-0 flex-1"
          value={month}
          onChange={(e) => update(year, e.target.value)}
        >
          <option value="">{unknownMonth}</option>
          {monthNames.map((name, i) => {
            const mm = String(i + 1).padStart(2, '0')
            return (
              <option key={mm} value={mm}>
                {name}
              </option>
            )
          })}
        </select>
        <label className="sr-only" htmlFor={`${id}-y`}>
          {yearLabel}
        </label>
        <input
          id={`${id}-y`}
          className="input w-24"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder={yearLabel}
          aria-invalid={invalid || undefined}
          value={year}
          onChange={(e) => update(e.target.value, month)}
        />
      </div>
    </fieldset>
  )
}
