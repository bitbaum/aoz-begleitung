import Link from '@/components/ui/Link'
import { INSPECTION_KIND_LABELS, INSPECTION_STATUS_LABELS } from '@/lib/config/inspections'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { formatWindow } from '@/lib/housing-ops/format'
import type { InspectionListRow } from '@/lib/housing-ops/queries'

const STATUS_BADGE: Record<InspectionListRow['status'], string> = {
  TO_SCHEDULE: 'badge badge-pending',
  SCHEDULED: 'badge badge-active',
  DONE: 'badge badge-ended',
  CANCELLED: 'badge badge-ended',
}

/**
 * One row per visit, a card on a phone. `showInspector` is off for an
 * inspector's own list (it is always them).
 */
export function InspectionList({
  rows,
  showInspector = true,
  showStatus = true,
}: {
  rows: InspectionListRow[]
  showInspector?: boolean
  /** Off where the heading above the list already says it. */
  showStatus?: boolean
}) {
  if (rows.length === 0) return <p className="text-sm text-ui-muted">{L.queueEmpty}</p>
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.id} data-guide="inspection">
          <Link
            href={`/inspections/${row.id}`}
            className="card block p-4 transition-colors hover:border-ui-border-strong"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ui-text">{INSPECTION_KIND_LABELS[row.kind]}</span>{' '}
              {showStatus && (
                <span className={STATUS_BADGE[row.status]}>
                  {INSPECTION_STATUS_LABELS[row.status]}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-ui-text">
              {row.unit.code} · {row.unit.address}
              {row.spotLabel && (
                <>
                  {' '}
                  · {L.room} {row.spotLabel}
                </>
              )}
            </p>
            <p className="mt-1 text-sm text-ui-muted">
              {row.scheduledFor && row.scheduledUntil
                ? formatWindow(row.scheduledFor, row.scheduledUntil)
                : L.unscheduled}
              {showInspector && row.inspectorName && <> · {row.inspectorName}</>}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  )
}
