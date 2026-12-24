'use client'

import { useActionState } from 'react'
import { DateInput } from '@/components/ui/DateInput'
import { TextBox } from '@/components/ui/TextBox'
import { createTandemRequest, logTandemMeeting, type TandemFormState } from '@/lib/actions/tandem'
import { TANDEM_MEETING_NOTE_MAX } from '@/lib/config/tandem'

/**
 * The two small tandem forms used on both sides (B15). They carry no words of
 * their own: the portal passes translated labels, the volunteer area German.
 */

const EMPTY: TandemFormState = {}

type Option = { value: string; label: string }

function Checkboxes({
  name,
  legend,
  options,
  checked = [],
}: {
  name: string
  legend: string
  options: Option[]
  /** Ticked to begin with: what the client already told us elsewhere. */
  checked?: readonly string[]
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ui-text">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map((option) => (
          <label key={option.value} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={checked.includes(option.value)}
              className="h-4 w-4 accent-action"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function TandemRequestForm({
  defaults,
  offers,
  slots,
  languages,
  labels,
}: {
  /** What we already know, so nothing is asked twice. */
  defaults: {
    shownName: string
    wants: readonly string[]
    languages: readonly string[]
    availability: readonly string[]
    area: string
  }
  offers: Option[]
  slots: Option[]
  languages: Option[]
  labels: {
    shownName: string
    shownNameHint: string
    wants: string
    languages: string
    availability: string
    area: string
    note: string
    noteHint: string
    submit: string
    sent: string
    errors: Record<string, string>
  }
}) {
  const [state, action, pending] = useActionState(createTandemRequest, EMPTY)
  if (state.ok) return <p className="text-sm text-status-success-text">{labels.sent}</p>
  return (
    <form action={action} className="space-y-4">
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{labels.shownName}</span>
        <input
          name="shownName"
          defaultValue={defaults.shownName}
          required
          maxLength={40}
          className="input min-h-[44px] w-full"
        />
        <span className="block text-xs text-ui-muted">{labels.shownNameHint}</span>
      </label>
      <Checkboxes name="wants" legend={labels.wants} options={offers} checked={defaults.wants} />
      <Checkboxes
        name="languages"
        legend={labels.languages}
        options={languages}
        checked={defaults.languages}
      />
      <Checkboxes
        name="availability"
        legend={labels.availability}
        options={slots}
        checked={defaults.availability}
      />
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{labels.area}</span>
        <input
          name="area"
          defaultValue={defaults.area}
          maxLength={80}
          className="input min-h-[44px] w-full"
        />
      </label>
      <TextBox label={labels.note} name="note" maxLength={300} rows={2} />
      <p className="text-xs text-ui-muted">{labels.noteHint}</p>
      {state.error ? (
        <p className="text-sm text-status-error-text">
          {labels.errors[state.error] ?? labels.errors.INVALID}
        </p>
      ) : null}
      <button type="submit" className="btn-primary min-h-[44px]" disabled={pending}>
        {labels.submit}
      </button>
    </form>
  )
}

export function MeetingLogForm({
  tandemId,
  side,
  locale,
  labels,
}: {
  tandemId: string
  side: 'CLIENT' | 'VOLUNTEER'
  locale?: string
  labels: {
    metOn: string
    note: string
    noteHint: string
    submit: string
    errors: Record<string, string>
  }
}) {
  const [state, action, pending] = useActionState(logTandemMeeting, EMPTY)
  return (
    <form action={action} className="space-y-2" key={state.ok ? 'saved' : 'open'}>
      <input type="hidden" name="tandemId" value={tandemId} />
      <input type="hidden" name="side" value={side} />
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{labels.metOn}</span>
        <DateInput
          locale={locale}
          name="metOn"
          type="date"
          required
          className="input min-h-[44px] w-full"
        />
      </label>
      <TextBox
        label={labels.note}
        name="note"
        required
        maxLength={TANDEM_MEETING_NOTE_MAX}
        rows={2}
      />
      <p className="text-xs text-ui-muted">{labels.noteHint}</p>
      {state.error ? (
        <p className="text-sm text-status-error-text">
          {labels.errors[state.error] ?? labels.errors.INVALID}
        </p>
      ) : null}
      <button type="submit" className="btn-outline min-h-[44px]" disabled={pending}>
        {labels.submit}
      </button>
    </form>
  )
}
