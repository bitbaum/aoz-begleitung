import { HomeAndSpotFields } from '@/components/forms/HomeAndSpotFields'
import type { Choices } from '@/lib/choices/types'
import { createInspection } from '@/lib/actions/inspections'
import { INSPECTION_KINDS, INSPECTION_KIND_LABELS } from '@/lib/config/inspections'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'

/**
 * «Neue Inspektion» by hand: the unit, optionally one room/spot OF that unit
 * (the action checks the spot belongs to it), and the kind.
 */
export function NewInspectionForm({ homes }: { homes: Choices }) {
  return (
    <form action={createInspection} className="grid grid-cols-1 gap-4 sm:grid-cols-4 sm:items-end">
      <HomeAndSpotFields
        homes={homes}
        homeLabel={L.newUnit}
        homePlaceholder={L.schedulePick}
        spotLabel={L.newSpot}
        spotPlaceholder={L.newSpotWhole}
        rooms
      />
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
