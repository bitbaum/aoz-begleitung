import { SheetLink } from '@/components/ui/Sheet'
import {
  SATISFACTION_EMOJIS,
  SATISFACTION_LABELS,
  SUPPORT_LEVEL_LABELS,
  getLabel,
} from '@/lib/constants'
import { PLACEMENT_STATUS_LABELS } from '@/lib/constants/labels/housing'
import { ALGORITHM_ACCURACY_LABELS } from '@/lib/constants/labels/dashboard'
import { daysSinceCeil, formatDate } from '@/lib/utils'
import { getCheckInInterval } from '@/lib/config/checkin-intervals'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { residentName } from '@/lib/utils/resident-name'

interface PlacementRow {
  id: string
  startDate: Date | string
  status: string
  residentId: string
  housingUnitId: string
  resident: { code: string; displayName: string | null; supportLevel: string | null }
  housingUnit: { code: string }
  checkIns: { createdAt: Date | string; overallSatisfaction: number }[]
}

interface Props {
  placements: PlacementRow[]
}

export function RecentPlacementsTable({ placements }: Props) {
  const now = new Date()

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-ui-text">
        {ALGORITHM_ACCURACY_LABELS.recentPlacementsTitle}
      </h2>
      {placements.length === 0 ? (
        <p className="text-ui-muted">{ALGORITHM_ACCURACY_LABELS.recentPlacementsEmpty}</p>
      ) : (
        <div className="sheet">
          {placements.slice(0, DISPLAY_LIMITS.unitMatches).map((placement) => {
            const { lastCheckIn, daysSinceCheckIn, isOverdue, supportLevel } = getCheckInStatus(
              placement,
              now,
            )
            return (
              <SheetLink
                key={placement.id}
                href={`/residents/${placement.residentId}`}
                title={residentName(placement.resident)}
                detail={[
                  placement.housingUnit.code,
                  `seit ${formatDate(placement.startDate)}`,
                  lastCheckIn
                    ? `Check-in vor ${daysSinceCheckIn === 1 ? '1 Tag' : `${daysSinceCheckIn} Tagen`}`
                    : null,
                  supportLevel !== 'STANDARD' ? getLabel(SUPPORT_LEVEL_LABELS, supportLevel) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={
                  isOverdue ? (
                    <span className="chip chip-warning">
                      {ALGORITHM_ACCURACY_LABELS.checkInOverdueBadge}
                    </span>
                  ) : placement.status !== 'ACTIVE' ? (
                    <span className="badge badge-ended">
                      {PLACEMENT_STATUS_LABELS[placement.status] || placement.status}
                    </span>
                  ) : lastCheckIn ? (
                    <span
                      className="text-lg"
                      role="img"
                      aria-label={SATISFACTION_LABELS[lastCheckIn.overallSatisfaction - 1]}
                    >
                      {SATISFACTION_EMOJIS[lastCheckIn.overallSatisfaction - 1]}
                    </span>
                  ) : undefined
                }
              />
            )
          })}
        </div>
      )}
    </section>
  )
}

function getCheckInStatus(placement: PlacementRow, now: Date) {
  const lastCheckIn = placement.checkIns[0] || null
  const supportLevel = placement.resident.supportLevel || 'STANDARD'
  const intervalDays = getCheckInInterval(supportLevel)
  const daysSinceCheckIn = lastCheckIn ? daysSinceCeil(lastCheckIn.createdAt, now) : null
  const daysSinceStart = daysSinceCeil(placement.startDate, now)
  const isOverdue =
    placement.status === 'ACTIVE' &&
    (daysSinceCheckIn === null ? daysSinceStart > intervalDays : daysSinceCheckIn > intervalDays)

  return { lastCheckIn, daysSinceCheckIn, isOverdue, supportLevel }
}
