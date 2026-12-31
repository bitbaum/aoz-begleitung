import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { countTransferRequests, getTransferRequests } from '@/lib/actions/transfers'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { PageHeader } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { formatRelativeDate } from '@/lib/utils'
import { requirePermission } from '@/lib/auth'
import { TransferActions } from './TransferActions'
import { CancelTransferButton } from './CancelTransferButton'
import {
  COMPLETE_TRANSFER_LABELS,
  UNFINISHED_MOVE_LABELS,
} from '@/lib/constants/labels/housing-ops'
import { listUnfinishedMoves } from '@/lib/housing-ops/queries'
import {
  TRANSFER_REQUEST_STATUS_LABELS,
  TRANSFER_ACTION_LABELS,
  UI_LABELS,
  PAGE_TITLES,
} from '@/lib/constants'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: PAGE_TITLES.transferRequests }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** `?status=`: open requests by default, one status, or `ALL`. Old links keep working. */
const STATUS_VIEWS = ['PENDING', 'APPROVED', 'DENIED', 'ALL'] as const
const LIST_SPEC = urlSpec([{ key: 'status', options: STATUS_VIEWS }])

export default async function TransferRequestsPage({ searchParams }: Props) {
  const viewer = await requirePermission('placements:write')
  const params = await searchParams
  const listQuery = parseListQuery(params, LIST_SPEC)
  // Validated against the views above: an unknown value never reaches the query.
  const statusFilter = chosen(listQuery, 'status') ?? 'PENDING'

  const limit = shownRows(params)
  const [requests, byStatus, unfinishedMoves] = await Promise.all([
    getTransferRequests(statusFilter === 'ALL' ? undefined : statusFilter, limit),
    countTransferRequests(),
    listUnfinishedMoves(viewer, { limit }),
  ])
  const counts = {
    all: Object.values(byStatus).reduce((sum, n) => sum + n, 0),
    pending: byStatus.PENDING ?? 0,
    approved: byStatus.APPROVED ?? 0,
    denied: byStatus.DENIED ?? 0,
  }
  const matching = statusFilter === 'ALL' ? counts.all : (byStatus[statusFilter] ?? 0)

  return (
    <div>
      <div className="mb-6">
        <PageHeader title={PAGE_TITLES.transferRequests} />
      </div>

      {/* Moved out, never moved in: finished here, before any new request. */}
      {unfinishedMoves.total > 0 && (
        <section aria-labelledby="unfinished-moves" className="card mb-6 space-y-3">
          <div>
            <h2 id="unfinished-moves" className="text-lg font-semibold text-ui-text">
              {UNFINISHED_MOVE_LABELS.title}{' '}
              <span className="numeric text-ui-muted">{unfinishedMoves.total}</span>
            </h2>
            <p className="text-sm text-ui-muted">{UNFINISHED_MOVE_LABELS.desc}</p>
          </div>
          <ul className="divide-y divide-ui-border">
            {unfinishedMoves.rows.map((move) => (
              <li
                key={move.residentId}
                className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <Link
                    href={`/residents/${move.residentId}`}
                    className="font-medium text-ui-text hover:underline"
                  >
                    {move.name}
                  </Link>
                  <p className="text-sm text-ui-muted">
                    {move.fromUnit && `${UNFINISHED_MOVE_LABELS.from} ${move.fromUnit.code}`}
                    {move.fromUnit && move.since && ' · '}
                    {move.since && formatRelativeDate(move.since)}
                  </p>
                </div>
                <Link
                  href={`/transfer-requests/complete?resident=${move.residentId}`}
                  className="btn-primary min-h-[44px] w-full sm:w-auto"
                >
                  {UNFINISHED_MOVE_LABELS.finish}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <FilterBar
        className="mb-6"
        labels={STAFF_FILTER_LABELS}
        view={listkitFilterBar({
          path: '/transfer-requests',
          params,
          spec: LIST_SPEC,
          query: listQuery,
          facets: [
            {
              key: 'status',
              label: 'Status',
              implicit: 'PENDING',
              options: [
                {
                  value: 'PENDING',
                  label: TRANSFER_REQUEST_STATUS_LABELS.PENDING,
                  count: counts.pending,
                },
                {
                  value: 'APPROVED',
                  label: TRANSFER_REQUEST_STATUS_LABELS.APPROVED,
                  count: counts.approved,
                },
                {
                  value: 'DENIED',
                  label: TRANSFER_REQUEST_STATUS_LABELS.DENIED,
                  count: counts.denied,
                },
                { value: 'ALL', label: UI_LABELS.all, count: counts.all },
              ],
            },
          ],
        })}
      />

      {/* Request List */}
      {requests.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-ui-muted">
            {statusFilter === 'PENDING'
              ? TRANSFER_ACTION_LABELS.emptyPending
              : TRANSFER_ACTION_LABELS.emptyOther}
          </p>
          {statusFilter !== 'PENDING' && (
            <Link
              href="/transfer-requests"
              className="btn-outline mt-4 inline-flex min-h-[44px] items-center"
            >
              {TRANSFER_ACTION_LABELS.filterReset}
            </Link>
          )}
        </div>
      ) : (
        <div data-guide="transfers" className="space-y-3">
          {requests.map((request) => (
            <TransferRequestCard key={request.id} request={request} />
          ))}
        </div>
      )}
      <ShowMore
        path="/transfer-requests"
        params={params}
        shown={limit}
        total={Math.max(matching, unfinishedMoves.total)}
      />
    </div>
  )
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'badge badge-pending',
  APPROVED: 'badge badge-active',
  DENIED: 'badge badge-ended',
  COMPLETED: 'badge badge-active',
  CANCELLED: 'badge badge-ended',
}

const STATUS_LABEL = TRANSFER_REQUEST_STATUS_LABELS

interface TransferRequestData {
  id: string
  status: string
  reason: string
  staffNotes: string | null
  createdAt: Date | string
  reviewedAt: Date | string | null
  resident: NamedResident & { id: string; supportLevel: string | null }
  currentPlacement: {
    id: string
    housingUnit: { id: string; code: string; address: string } | null
  } | null
  targetUnit: { id: string; code: string; address: string } | null
}

function TransferRequestCard({ request }: { request: TransferRequestData }) {
  return (
    <div data-guide="transfer" className="card p-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-ui-text">{residentName(request.resident)}</h3>
            <span className={STATUS_BADGE[request.status] || 'badge'}>
              {STATUS_LABEL[request.status] || request.status}
            </span>
          </div>
          <p className="text-sm text-ui-muted">
            {formatRelativeDate(request.createdAt)}
            {request.currentPlacement?.housingUnit && (
              <>
                {' '}
                · {TRANSFER_ACTION_LABELS.fromUnit} {request.currentPlacement.housingUnit.code}
              </>
            )}
            {request.targetUnit && (
              <>
                {' '}
                · {TRANSFER_ACTION_LABELS.toUnit} {request.targetUnit.code}
              </>
            )}
          </p>
        </div>
      </div>

      <p className="text-sm text-ui-muted mb-3">{request.reason}</p>

      {request.staffNotes && (
        <div className="p-2 bg-ui-subtle rounded text-sm text-ui-muted mb-3">
          <span className="font-medium">{TRANSFER_ACTION_LABELS.noteLabel}</span>{' '}
          {request.staffNotes}
        </div>
      )}

      {request.status === 'PENDING' && (
        <div data-guide="transfer-answer">
          <TransferActions requestId={request.id} />
        </div>
      )}

      {/* An approved request whose resident never moved is unfinished work,
          not history — keep the handoff into matching visible on the card. */}
      {request.status === 'APPROVED' && (
        <div className="flex flex-wrap items-center gap-x-4">
          {/* The move itself, closing the request as COMPLETED. */}
          {request.currentPlacement && (
            <Link
              href={`/transfer-requests/complete?request=${request.id}`}
              className="btn-primary inline-flex min-h-[44px] items-center px-4 text-sm"
            >
              {COMPLETE_TRANSFER_LABELS.open}
            </Link>
          )}
          <Link
            href={`/matching?resident=${request.resident.id}`}
            className="inline-flex min-h-[44px] items-center text-sm font-medium text-action hover:underline"
          >
            {TRANSFER_ACTION_LABELS.approvedNextStep}
          </Link>
          <CancelTransferButton requestId={request.id} />
        </div>
      )}
    </div>
  )
}
