import { StatCard, StatStrip } from '@/components/ui/Card'
import { getDateDaysAgo } from '@/lib/utils'

interface Props {
  occupancy: number
  totalBeds: number
  totalRooms: number
  privateRooms: number
  sharedRooms: number
  interpersonalIncidents: { date: Date | string; resolvedAt: Date | string | null }[]
  maintenanceIncidents: { resolvedAt: Date | string | null }[]
}

export function UnitOverviewCards({
  occupancy,
  totalBeds,
  totalRooms,
  privateRooms,
  sharedRooms,
  interpersonalIncidents,
  maintenanceIncidents,
}: Props) {
  const thirtyDaysAgo = getDateDaysAgo(30)
  const recentConflicts = interpersonalIncidents.filter((i) => new Date(i.date) > thirtyDaysAgo)
  const openRepairs = maintenanceIncidents.filter((i) => !i.resolvedAt).length

  return (
    <div className="mb-6">
      <StatStrip>
        <StatCard label="Betten belegt" value={`${occupancy} / ${totalBeds}`} />
        <StatCard
          label="Zimmer"
          value={totalRooms}
          subtitle={`${privateRooms} privat, ${sharedRooms} geteilt`}
        />
        <StatCard
          label="Konflikte (30 Tage)"
          value={recentConflicts.length}
          trend={recentConflicts.length > 0 ? 'warning' : 'neutral'}
        />
        <StatCard
          label="Offene Reparaturen"
          value={openRepairs}
          trend={openRepairs > 0 ? 'warning' : 'neutral'}
        />
      </StatStrip>
    </div>
  )
}
