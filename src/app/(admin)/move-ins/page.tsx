import { PendingButton } from '@/components/ui/PendingButton'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { hasPermission, requirePermission } from '@/lib/auth'
import { PageHeader } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { setMoveInItem } from '@/lib/actions/move-in'
import { listMoveIns } from '@/lib/housing-ops/queries'
import { MOVE_IN_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

/**
 * Move-in checklists (B11) — Liegenschaften and Betreuung both work them. A
 * new placement brings its checklist by existing; nothing has to start it.
 */
export default async function MoveInsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>
}) {
  const user = await requirePermission('placements:read')
  const canTick = hasPermission(user, 'placements:write')
  const params = await searchParams
  const limit = shownRows(params)
  const { rows: moveIns, total } = await listMoveIns(user, new Date(), { limit })

  return (
    <div className="space-y-6">
      <PageHeader title={L.pageTitle} description={L.pageDesc} />
      {moveIns.length === 0 ? (
        <p className="text-sm text-ui-muted">{L.empty}</p>
      ) : (
        <ul data-guide="movein" className="space-y-4">
          {moveIns.map((moveIn) => (
            <li key={moveIn.placementId} className="card space-y-3 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <Link
                    href={`/residents/${moveIn.residentId}`}
                    className="font-semibold text-ui-text hover:underline"
                  >
                    {moveIn.residentName}
                  </Link>
                  <p className="text-sm text-ui-muted">
                    {moveIn.unit.code} · {moveIn.unit.address} · {L.since}{' '}
                    {formatDate(moveIn.startDate)}
                  </p>
                </div>
                <span
                  className={
                    moveIn.progress.complete ? 'badge badge-active' : 'badge badge-pending'
                  }
                >
                  {moveIn.progress.complete
                    ? L.complete
                    : `${moveIn.progress.done}/${moveIn.progress.total} ${L.done}`}
                </span>
              </div>
              <ul data-guide="movein-list" className="divide-y divide-ui-border">
                {moveIn.entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex min-h-[44px] items-center justify-between gap-3 py-1"
                  >
                    <span className={entry.doneAt ? 'text-ui-muted line-through' : 'text-ui-text'}>
                      {entry.label}
                    </span>
                    {canTick && (
                      <form action={setMoveInItem}>
                        <input type="hidden" name="placementId" value={moveIn.placementId} />
                        <input type="hidden" name="item" value={entry.id} />
                        <input type="hidden" name="done" value={entry.doneAt ? 'false' : 'true'} />
                        <PendingButton
                          className={
                            entry.doneAt
                              ? 'min-h-[44px] px-2 text-sm text-ui-muted hover:underline'
                              : 'btn-outline min-h-[44px] px-3 text-sm'
                          }
                        >
                          {entry.doneAt ? L.untick : L.tick}
                        </PendingButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <ShowMore path="/move-ins" params={params} shown={limit} total={total} />
    </div>
  )
}
