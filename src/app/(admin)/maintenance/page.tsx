import { SheetLink } from '@/components/ui/Sheet'
import { Glyph } from '@/components/ui/Glyph'
import type { Metadata } from 'next'
import { db, maintenanceRequest } from '@/lib/db'
import { monthStart, zurichDay } from '@/lib/chores/adapt'
import { eq, and, inArray, notInArray, asc, desc, count, gte, type SQL } from 'drizzle-orm'
import Link from '@/components/ui/Link'
import { hasPermission } from '@/lib/auth/role-policy'
import { requirePermission } from '@/lib/auth'
import { unitIdInWorld } from '@/lib/simulation/world'

export const metadata: Metadata = { title: 'Reparaturen' }
import {
  MAINTENANCE_CATEGORY_ICONS,
  MAINTENANCE_PRIORITY_LABELS,
  MAINTENANCE_PRIORITY_COLORS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_STATUS_COLORS,
  MAINTENANCE_STAT_LABELS,
  MAINTENANCE_PAGE_LABELS,
  UI_LABELS,
  getLabel,
} from '@/lib/constants'
import { formatRelativeDate } from '@/lib/utils'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { PageHeader } from '@/components/ui/Page'
import type { MaintenanceStatus } from '@/lib/db'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { RESIDENT_NAME_SELECT, type NamedResident } from '@/lib/utils/resident-name'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** `?status=`: the active ones by default, one status, or `all`. Old links keep working. */
const STATUS_VIEWS = ['active', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'all'] as const
/** The views where nothing waits any more. */
const OVER: readonly string[] = ['COMPLETED', 'all']

const LIST_SPEC = urlSpec([{ key: 'status', options: STATUS_VIEWS }])

/**
 * The repair board. `maintenance:read` — the permission the NAV has always
 * declared for this page, now actually enforced.
 *
 * It was not. The page had no guard at all, so every signed-in staff member
 * could open it, and the three server actions behind its buttons check only
 * `requireStaffAuth()`. Verified in production on 2026-08-31 as a
 * Sozialarbeiter*in, who holds neither `maintenance:read` nor
 * `maintenance:write`: the nav correctly hid Wartung, the URL served the whole
 * board, and it offered "Neue Anfrage", "Zuweisen" and "Abschliessen".
 *
 * A permission that only the menu honours is worse than no permission, because
 * reading `ROLE_PERMISSIONS` tells you a boundary exists. Same shape as
 * /settings and /analytics.
 *
 * If other roles SHOULD be able to report a defect they noticed on a visit —
 * plausible in distributed housing, where whoever is there is who sees it —
 * that is a deliberate change to ROLE_PERMISSIONS, not an unguarded page.
 */
export default async function MaintenancePage({ searchParams }: Props) {
  const viewer = await requirePermission('maintenance:read')
  const mayOrder = hasPermission(viewer, 'maintenance:write')
  const params = await searchParams
  const shown = shownRows(params)
  const listQuery = parseListQuery(params, LIST_SPEC)
  // Validated against the views above: an unknown value used to reach the SQL enum.
  const statusFilter = chosen(listQuery, 'status') ?? 'active'

  // Every ticket belongs to a flat; the board and its counters keep to the
  // viewer's world's flats.
  const inWorld = unitIdInWorld(viewer, maintenanceRequest.housingUnitId)

  // Build where clause based on status filter
  let statusClause: SQL | undefined
  if (statusFilter === 'active') {
    statusClause = inArray(maintenanceRequest.status, [
      'OPEN',
      'ASSIGNED',
      'IN_PROGRESS',
      'ON_HOLD',
    ])
  } else if (statusFilter !== 'all') {
    statusClause = eq(maintenanceRequest.status, statusFilter as MaintenanceStatus)
  }
  const whereClause = and(inWorld, statusClause)

  const [requests, statusGroups, urgentActiveCount, completedThisMonth] = await Promise.all([
    db.query.maintenanceRequest.findMany({
      where: whereClause,
      columns: {
        id: true,
        title: true,
        description: true,
        category: true,
        priority: true,
        status: true,
        location: true,
        assignedTo: true,
        createdAt: true,
        housingUnitId: true,
        reportedById: true,
      },
      with: {
        housingUnit: {
          columns: { code: true },
        },
        spot: {
          columns: { code: true, label: true },
        },
        reportedBy: {
          columns: RESIDENT_NAME_SELECT,
        },
      },
      // What waits longest comes first; what is done, the other way round.
      orderBy: [
        desc(maintenanceRequest.priority),
        (OVER.includes(statusFilter) ? desc : asc)(maintenanceRequest.createdAt),
      ],
      limit: shown,
    }),
    // Aggregate tab counts by status (single query instead of fetching all rows)
    db
      .select({ status: maintenanceRequest.status, count: count() })
      .from(maintenanceRequest)
      .where(inWorld)
      .groupBy(maintenanceRequest.status),
    // Urgent + still-active requests (separate query — combines priority + status NOT IN)
    db.$count(
      maintenanceRequest,
      and(
        inWorld,
        eq(maintenanceRequest.priority, 'URGENT'),
        notInArray(maintenanceRequest.status, ['COMPLETED', 'CANCELLED']),
      ),
    ),
    db.$count(
      maintenanceRequest,
      and(
        inWorld,
        eq(maintenanceRequest.status, 'COMPLETED'),
        gte(maintenanceRequest.completedAt, new Date(monthStart(zurichDay(new Date())))),
      ),
    ),
  ])

  const statusCounts = statusGroups.reduce<Record<string, number>>((acc, g) => {
    acc[g.status] = g.count
    return acc
  }, {})
  const totalRequests = statusGroups.reduce((sum, g) => sum + g.count, 0)
  const activeCount = totalRequests - (statusCounts.COMPLETED ?? 0) - (statusCounts.CANCELLED ?? 0)

  const stats = {
    total: totalRequests,
    open: statusCounts.OPEN ?? 0,
    assigned: statusCounts.ASSIGNED ?? 0,
    inProgress: statusCounts.IN_PROGRESS ?? 0,
    onHold: statusCounts.ON_HOLD ?? 0,
    completed: statusCounts.COMPLETED ?? 0,
    urgent: urgentActiveCount,
    active: activeCount,
  }

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={MAINTENANCE_PAGE_LABELS.title}
          actions={
            <Link href="/maintenance/new" className="btn-primary">
              {MAINTENANCE_PAGE_LABELS.newRequest}
            </Link>
          }
        />
      </div>

      {/* Urgent Alert */}
      {stats.urgent > 0 && (
        <div className="mb-6 p-4 bg-status-error/8 border border-status-error/25 rounded-lg">
          <div className="flex items-center gap-3">
            <Glyph name="siren" className="h-6 w-6" />
            <div>
              <p className="font-semibold text-status-error-text">
                {stats.urgent}{' '}
                {stats.urgent > 1
                  ? MAINTENANCE_PAGE_LABELS.urgentAlertSuffix
                  : MAINTENANCE_PAGE_LABELS.urgentAlertSuffixSingular}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="mb-6">
        <StatStrip>
          <StatCard
            label={MAINTENANCE_STATUS_LABELS.OPEN}
            value={stats.open}
            trend={stats.open > 0 ? 'warning' : 'neutral'}
          />
          <StatCard label={MAINTENANCE_STATUS_LABELS.IN_PROGRESS} value={stats.inProgress} />
          <StatCard
            label={MAINTENANCE_PRIORITY_LABELS.URGENT}
            value={stats.urgent}
            trend={stats.urgent > 0 ? 'warning' : 'neutral'}
          />
          <StatCard label={MAINTENANCE_STAT_LABELS.completedThisMonth} value={completedThisMonth} />
        </StatStrip>
      </div>

      <FilterBar
        className="mb-6"
        labels={STAFF_FILTER_LABELS}
        view={listkitFilterBar({
          path: '/maintenance',
          params,
          spec: LIST_SPEC,
          query: listQuery,
          facets: [
            {
              key: 'status',
              label: 'Status',
              implicit: 'active',
              options: [
                { value: 'active', label: UI_LABELS.active, count: stats.active },
                { value: 'OPEN', label: MAINTENANCE_STATUS_LABELS.OPEN, count: stats.open },
                {
                  value: 'IN_PROGRESS',
                  label: MAINTENANCE_STATUS_LABELS.IN_PROGRESS,
                  count: stats.inProgress,
                },
                {
                  value: 'COMPLETED',
                  label: MAINTENANCE_STATUS_LABELS.COMPLETED,
                  count: stats.completed,
                },
                { value: 'all', label: UI_LABELS.all, count: stats.total },
              ],
            },
          ],
        })}
      />

      {/* Request List */}
      {requests.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-ui-muted mb-4">{MAINTENANCE_PAGE_LABELS.noRequests}</p>
          <Link href="/maintenance/new" className="btn-primary">
            {MAINTENANCE_PAGE_LABELS.createRequest}
          </Link>
        </div>
      ) : (
        <>
          <div data-guide="repairs" className="sheet">
            {requests.map((request) => (
              <RequestRow key={request.id} request={request} mayOrder={mayOrder} />
            ))}
          </div>
          <ShowMore
            path="/maintenance"
            params={params}
            shown={requests.length}
            total={
              statusFilter === 'active'
                ? stats.active
                : statusFilter === 'all'
                  ? stats.total
                  : (statusCounts[statusFilter] ?? 0)
            }
          />
        </>
      )}
    </div>
  )
}

interface RequestRowData {
  id: string
  title: string
  description: string
  category: string
  priority: string
  status: string
  location: string | null
  assignedTo: string | null
  createdAt: Date | string
  housingUnitId: string
  reportedById: string | null
  housingUnit: { code: string }
  spot: { code: string; label: string | null } | null
  reportedBy: (NamedResident & { id: string }) | null
}

function RequestRow({ request, mayOrder }: { request: RequestRowData; mayOrder: boolean }) {
  const place = request.spot?.label || request.spot?.code || request.location
  return (
    <SheetLink
      href={`/maintenance/${request.id}`}
      guide="repair"
      leading={
        <Glyph
          name={MAINTENANCE_CATEGORY_ICONS[request.category] || 'wrench'}
          className="h-5 w-5 shrink-0 text-action"
        />
      }
      title={request.title}
      detail={[
        request.housingUnit.code,
        place,
        request.assignedTo ??
          (request.status === 'OPEN' ? MAINTENANCE_PAGE_LABELS.nobodyYet : null),
        request.status === 'OPEN' && mayOrder ? MAINTENANCE_PAGE_LABELS.orderReady : null,
        formatRelativeDate(request.createdAt),
      ]
        .filter(Boolean)
        .join(' · ')}
      trailing={
        <span className="flex gap-1.5">
          {(request.priority === 'URGENT' || request.priority === 'HIGH') && (
            <span className={`chip ${MAINTENANCE_PRIORITY_COLORS[request.priority] || ''}`}>
              {getLabel(MAINTENANCE_PRIORITY_LABELS, request.priority)}
            </span>
          )}
          <span className={`badge ${MAINTENANCE_STATUS_COLORS[request.status] || 'badge-ended'}`}>
            {getLabel(MAINTENANCE_STATUS_LABELS, request.status)}
          </span>
        </span>
      }
    />
  )
}
