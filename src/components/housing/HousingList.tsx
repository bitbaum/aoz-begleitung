import { STAFF_INTL } from '@/lib/config/staff-language'
import { SheetLink } from '@/components/ui/Sheet'
import { Home } from 'lucide-react'
import { HOUSING_STATUS_LABELS } from '@/lib/constants/labels/housing'
import { HOUSING_LIST_LABELS } from '@/lib/constants/labels'
import { unitLabel } from '@/lib/utils/unit-name'
import { EmptyState, ListShell } from '@/components/ui/Page'

export interface HousingListItem {
  id: string
  code: string
  /** Required, not optional — `null` means unnamed, missing means unasked. */
  nickname: string | null
  address: string
  status: string
  totalBeds: number
  totalRooms: number
  wheelchairAccess: boolean
  placementCount: number
  incidentCount: number
  buildingCode?: string | null
}

function groupHousingUnits(
  units: HousingListItem[],
): { heading: string | null; units: HousingListItem[] }[] {
  const hasGroups = units.some((unit) => unit.buildingCode && unit.buildingCode.trim() !== '')
  if (!hasGroups) return [{ heading: null, units }]

  const buckets = new Map<string, HousingListItem[]>()
  const ungrouped: HousingListItem[] = []
  for (const unit of units) {
    const code = unit.buildingCode?.trim()
    if (!code) {
      ungrouped.push(unit)
      continue
    }
    const list = buckets.get(code) ?? []
    list.push(unit)
    buckets.set(code, list)
  }

  const groups = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b, STAFF_INTL))
    .map(([code, grouped]) => ({
      heading: HOUSING_LIST_LABELS.buildingGroup(code),
      units: grouped,
    }))

  if (ungrouped.length > 0) {
    groups.push({ heading: HOUSING_LIST_LABELS.ungroupedBuilding, units: ungrouped })
  }
  return groups
}

export function HousingList({ units }: { units: HousingListItem[] }) {
  if (units.length === 0) {
    return (
      <EmptyState
        title={HOUSING_LIST_LABELS.emptyDefault}
        description="Unterkünfte werden über den Erfassungsprozess angelegt und erscheinen danach hier."
      />
    )
  }

  const groups = groupHousingUnits(units)

  return (
    <ListShell>
      <div className="divide-y divide-ui-border">
        {groups.map((group) => (
          <div key={group.heading ?? 'all'}>
            {group.heading && <p className="eyebrow px-4 pt-4 pb-1">{group.heading}</p>}
            {group.units.map((unit) => (
              <UnitRow key={unit.id} unit={unit} />
            ))}
          </div>
        ))}
      </div>
    </ListShell>
  )
}

function UnitRow({ unit }: { unit: HousingListItem }) {
  const free = Math.max(unit.totalBeds - unit.placementCount, 0)
  const isOpen = unit.status === 'AVAILABLE' || unit.status === 'FULL'

  return (
    <SheetLink
      href={`/housing/${unit.id}`}
      leading={<Home className="h-5 w-5 shrink-0 text-action" aria-hidden="true" />}
      title={unitLabel(unit)}
      detail={[
        unit.address,
        HOUSING_LIST_LABELS.bedsTaken(unit.placementCount, Math.max(unit.totalBeds, 0)),
        unit.wheelchairAccess ? HOUSING_LIST_LABELS.wheelchair : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      trailing={
        <span className="flex gap-1.5">
          {unit.incidentCount > 0 && (
            <span className="badge badge-pending">
              {HOUSING_LIST_LABELS.conflictCount(unit.incidentCount)}
            </span>
          )}
          {/* A full flat is a flat doing its job; only a free bed or a flat out
              of use is worth a chip. */}
          {!isOpen ? (
            <span className="badge badge-ended">
              {HOUSING_STATUS_LABELS[unit.status as keyof typeof HOUSING_STATUS_LABELS]}
            </span>
          ) : free > 0 ? (
            <span className="badge badge-active">{HOUSING_LIST_LABELS.bedsFree(free)}</span>
          ) : null}
        </span>
      }
    />
  )
}
