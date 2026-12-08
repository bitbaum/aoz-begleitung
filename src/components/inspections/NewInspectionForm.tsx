'use client'

import { useState } from 'react'
import { createInspection } from '@/lib/actions/inspections'
import { INSPECTION_KINDS, INSPECTION_KIND_LABELS } from '@/lib/config/inspections'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'

export interface NewInspectionUnit {
  id: string
  code: string
  address: string
  spots: { id: string; label: string }[]
}

/**
 * «Neue Inspektion» by hand: the unit, optionally one room/spot OF that unit
 * (the action checks the spot belongs to it), and the kind.
 */
export function NewInspectionForm({ units }: { units: NewInspectionUnit[] }) {
  const [unitId, setUnitId] = useState('')
  const unit = units.find((u) => u.id === unitId)

  return (
    <form action={createInspection} className="grid grid-cols-1 gap-4 sm:grid-cols-4 sm:items-end">
      <div>
        <label htmlFor="new-unit" className="label">
          {L.newUnit}
        </label>
        <select
          id="new-unit"
          name="housingUnitId"
          className="input"
          required
          value={unitId}
          onChange={(e) => setUnitId(e.target.value)}
        >
          <option value="" disabled>
            {L.schedulePick}
          </option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.code} · {u.address}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="new-spot" className="label">
          {L.newSpot}
        </label>
        <select
          id="new-spot"
          name="spotId"
          className="input"
          // Re-mount per unit so a spot of the previous unit is never submitted.
          key={unitId}
          defaultValue=""
          disabled={!unit || unit.spots.length === 0}
        >
          <option value="">{L.newSpotWhole}</option>
          {unit?.spots.map((spot) => (
            <option key={spot.id} value={spot.id}>
              {spot.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="new-kind" className="label">
          {L.newKind}
        </label>
        <select id="new-kind" name="kind" className="input" defaultValue="PERIODIC_GENERAL">
          {INSPECTION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {INSPECTION_KIND_LABELS[kind]}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn-primary min-h-[44px]">
        {L.newSubmit}
      </button>
    </form>
  )
}
