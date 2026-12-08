'use client'

import { useActionState, useState } from 'react'
import { completeTransfer, type CompleteTransferState } from '@/lib/actions/transfers'
import { TextBox } from '@/components/ui/TextBox'
import { COMPLETE_TRANSFER_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { END_REASON_LABELS } from '@/lib/constants'
import { MAX_INLINE_ROOMS, type OfferedMover } from '@/lib/housing-ops/transfer'

export interface TransferUnitOption {
  id: string
  code: string
  address: string
  freeSpots: { id: string; label: string }[]
}

/** Who is offered — built by `offeredMovers` (lib/housing-ops/transfer). */
export type TransferMover = OfferedMover

export function CompleteTransferForm({
  requestId,
  unfinishedMove = false,
  movers,
  units,
  defaultUnitId,
}: {
  requestId: string | null
  /** Finishing a move left half-done: there is no current placement to end. */
  unfinishedMove?: boolean
  movers: TransferMover[]
  units: TransferUnitOption[]
  defaultUnitId: string | null
}) {
  const [state, formAction, pending] = useActionState<CompleteTransferState, FormData>(
    completeTransfer,
    {},
  )
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(movers.filter((m) => m.fixed || m.preselected).map((m) => m.key)),
  )
  const [mode, setMode] = useState<'existing' | 'new'>(units.length > 0 ? 'existing' : 'new')
  const [unitId, setUnitId] = useState<string>(defaultUnitId ?? '')
  const unit = units.find((u) => u.id === unitId)

  const toggle = (key: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(key)
      else next.delete(key)
      return next
    })

  return (
    <form action={formAction} className="space-y-6">
      {requestId && <input type="hidden" name="requestId" value={requestId} />}

      <fieldset className="card space-y-3 p-4">
        <legend className="font-semibold text-ui-text">{L.movers}</legend>
        <p className="text-sm text-ui-muted">{L.moversHint}</p>
        {movers.map((mover) => {
          const on = selected.has(mover.key)
          return (
            <div key={mover.key} className="space-y-2">
              <label className="flex min-h-[44px] items-center gap-3 text-ui-text">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={on}
                  disabled={mover.fixed}
                  onChange={(e) => toggle(mover.key, e.target.checked)}
                />
                <span>
                  {mover.name}
                  {mover.note && <span className="text-sm text-ui-muted"> · {mover.note}</span>}
                </span>
              </label>
              {on && mode === 'existing' && unit && (
                <select name={mover.key} className="input" defaultValue="" aria-label={mover.name}>
                  <option value="">{L.spotAuto}</option>
                  {unit.freeSpots.map((spot) => (
                    <option key={spot.id} value={spot.id}>
                      {spot.label}
                    </option>
                  ))}
                </select>
              )}
              {on && !(mode === 'existing' && unit) && (
                <input type="hidden" name={mover.key} value="" />
              )}
            </div>
          )
        })}
      </fieldset>

      <fieldset className="card space-y-4 p-4">
        <legend className="font-semibold text-ui-text">{L.target}</legend>
        <div className="flex flex-wrap gap-4">
          <label className="flex min-h-[44px] items-center gap-2">
            <input
              type="radio"
              name="targetMode"
              checked={mode === 'existing'}
              onChange={() => setMode('existing')}
              disabled={units.length === 0}
            />
            {L.targetExisting}
          </label>
          <label className="flex min-h-[44px] items-center gap-2">
            <input
              type="radio"
              name="targetMode"
              checked={mode === 'new'}
              onChange={() => setMode('new')}
            />
            {L.targetNew}
          </label>
        </div>

        {mode === 'existing' ? (
          <select
            name="targetUnitId"
            className="input"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            required
            aria-label={L.targetExisting}
          >
            <option value="" disabled>
              {L.targetPick}
            </option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} · {u.address} ({u.freeSpots.length} {L.freeSpots})
              </option>
            ))}
          </select>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="new-code" className="label">
                {L.newCode}
              </label>
              <input id="new-code" name="newUnitCode" className="input" required maxLength={40} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="new-address" className="label">
                {L.newAddress}
              </label>
              <input
                id="new-address"
                name="newUnitAddress"
                className="input"
                required
                maxLength={200}
              />
            </div>
            <div>
              <label htmlFor="new-rooms" className="label">
                {L.newRooms}
              </label>
              <input
                id="new-rooms"
                name="newUnitRooms"
                type="number"
                min={1}
                max={MAX_INLINE_ROOMS}
                defaultValue={Math.max(1, selected.size)}
                className="input"
                required
              />
            </div>
            <p className="text-sm text-ui-muted sm:col-span-3">{L.newHint}</p>
          </div>
        )}
      </fieldset>

      <div className="card space-y-4 p-4">
        <div hidden={unfinishedMove}>
          <label htmlFor="transfer-reason" className="label">
            {L.reason}
          </label>
          <select
            id="transfer-reason"
            name="transferReason"
            className="input"
            defaultValue="REQUEST"
          >
            {Object.entries(END_REASON_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <TextBox name="notes" label={L.notes} rows={2} maxLength={2000} />
      </div>

      {state.error && (
        <p role="alert" className="alert-error">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        className="btn-primary min-h-[44px] w-full sm:w-auto"
        disabled={pending}
      >
        {pending ? '…' : L.submit}
      </button>
    </form>
  )
}
