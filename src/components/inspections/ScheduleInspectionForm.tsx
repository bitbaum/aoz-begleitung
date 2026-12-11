'use client'

import { useActionState, useState } from 'react'
import { scheduleInspection, type InspectionActionState } from '@/lib/actions/inspections'
import { DateInput } from '@/components/ui/DateInput'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'

export function ScheduleInspectionForm({
  inspectionId,
  inspectors,
  current,
  rescheduling,
}: {
  inspectionId: string
  inspectors: { id: string; name: string }[]
  current: { inspectorId: string | null; from: string; until: string }
  rescheduling: boolean
}) {
  const [state, formAction, pending] = useActionState<InspectionActionState, FormData>(
    scheduleInspection,
    {},
  )

  // Controlled, not `defaultValue`: React resets a form after its action runs,
  // and a reset <select> falls back to the first <option> ("Bitte wählen"),
  // because React never marks the default option as `defaultSelected`. The
  // booked inspector must stay chosen when rescheduling (live 2026-12-08).
  const [inspectorId, setInspectorId] = useState(current.inspectorId ?? '')
  const [syncedFrom, setSyncedFrom] = useState(current.inspectorId)
  if (syncedFrom !== current.inspectorId) {
    // A new booking arrived from the server (after a save): follow it.
    setSyncedFrom(current.inspectorId)
    setInspectorId(current.inspectorId ?? '')
  }

  if (inspectors.length === 0) {
    return <p className="alert-info">{L.scheduleNoInspector}</p>
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="inspectionId" value={inspectionId} />
      <p className="text-sm text-ui-muted">{L.scheduleHint}</p>
      <div>
        <label htmlFor="schedule-inspector" className="label">
          {L.scheduleInspector}
        </label>
        <select
          id="schedule-inspector"
          name="inspectorId"
          className="input"
          value={inspectorId}
          onChange={(event) => setInspectorId(event.target.value)}
          required
        >
          <option value="" disabled>
            {L.schedulePick}
          </option>
          {inspectors.map((inspector) => (
            <option key={inspector.id} value={inspector.id}>
              {inspector.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="schedule-from" className="label">
            {L.scheduleFrom}
          </label>
          <DateInput
            id="schedule-from"
            type="datetime-local"
            name="from"
            defaultValue={current.from}
            className="input"
            required
          />
        </div>
        <div>
          <label htmlFor="schedule-until" className="label">
            {L.scheduleUntil}
          </label>
          <DateInput
            id="schedule-until"
            type="datetime-local"
            name="until"
            defaultValue={current.until}
            className="input"
            required
          />
        </div>
      </div>
      {state.error && (
        <p role="alert" className="alert-error">
          {state.error}
        </p>
      )}
      {state.ok && state.message && (
        <p role="status" className="alert-success">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        className="btn-primary min-h-[44px] w-full sm:w-auto"
        disabled={pending}
      >
        {pending ? L.saving : rescheduling ? L.rescheduleTitle : L.scheduleSubmit}
      </button>
    </form>
  )
}
