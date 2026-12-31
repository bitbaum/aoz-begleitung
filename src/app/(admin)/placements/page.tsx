import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { SheetLink } from '@/components/ui/Sheet'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import type { Metadata } from 'next'
import { residentSearchFields, searchText } from '@/lib/search/text-search'
import { db, housingUnit, placement, satisfactionCheckIn } from '@/lib/db'
import { searchResidents } from '@/lib/residents/list'
import { and, asc, eq, ilike, inArray, ne, isNotNull, desc, count, avg, or, sql } from 'drizzle-orm'
import Link from '@/components/ui/Link'
import {
  PLACEMENT_STATUS_LABELS,
  PLACEMENT_LIST_LABELS,
  END_REASON_LABELS,
  SATISFACTION_EMOJIS,
  DASHBOARD_LABELS,
  UI_LABELS,
  getLabel,
} from '@/lib/constants'

import { getCheckInInterval } from '@/lib/config/checkin-intervals'

export const metadata: Metadata = { title: 'Belegung' }
import { daysSinceCeil, formatDate } from '@/lib/utils'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { PageHeader } from '@/components/ui/Page'
import { requirePermission } from '@/lib/auth'
import { residentIdInWorld, residentWorldFilter, unitWorldFilter } from '@/lib/simulation/world'
import {
  RESIDENT_NAME_SELECT,
  residentInitials,
  residentName,
  type NamedResident,
} from '@/lib/utils/resident-name'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const LIST_SPEC = urlSpec([
  { key: 'status', options: ['active', 'ended', 'all'] },
  { key: 'overdue', kind: 'flag' },
  { key: 'conflicts', kind: 'flag' },
])

/** How many of the best-matching people a typed text follows into the list. */
const SEARCH_REACH = 500

export default async function PlacementsListPage({ searchParams }: Props) {
  const params = await searchParams
  const viewer = await requirePermission('placements:read')
  const shown = shownRows(params)
  // A placement belongs to its resident's world; list and counters keep to the viewer's.
  const inWorld = residentIdInWorld(viewer, placement.residentId)
  const listQuery = parseListQuery(params, LIST_SPEC)
  const statusFilter = chosen(listQuery, 'status') ?? 'active'
  const query = listQuery.q.toLowerCase()
  const overdueOnly = chosen(listQuery, 'overdue') === '1'
  const conflictsOnly = chosen(listQuery, 'conflicts') === '1'

  // Typed text is looked up among ALL people and flats first: narrowing only
  // the newest rows would hide exactly the long-running placements.
  const found = query
    ? await Promise.all([
        searchResidents(residentWorldFilter(viewer), query),
        db
          .select({ id: housingUnit.id })
          .from(housingUnit)
          .where(
            and(
              unitWorldFilter(viewer),
              or(ilike(housingUnit.code, `%${query}%`), ilike(housingUnit.address, `%${query}%`)),
            ),
          ),
      ])
    : null
  const among = (column: AnyPgColumn, ids: string[]) =>
    ids.length > 0 ? inArray(column, ids) : sql`false`
  const matchesTyped = found
    ? or(
        among(placement.residentId, found[0].slice(0, SEARCH_REACH)),
        among(
          placement.housingUnitId,
          found[1].map((unit) => unit.id),
        ),
      )
    : undefined

  const [placements, statusGroups, avgSatisfactionAgg, conflictEndsCount] = await Promise.all([
    db.query.placement.findMany({
      where: and(
        inWorld,
        matchesTyped,
        statusFilter === 'active'
          ? eq(placement.status, 'ACTIVE')
          : statusFilter === 'ended'
            ? ne(placement.status, 'ACTIVE')
            : undefined,
      ),
      columns: {
        id: true,
        status: true,
        startDate: true,
        endDate: true,
        satisfactionRating: true,
        endReason: true,
        residentId: true,
        housingUnitId: true,
      },
      with: {
        resident: {
          columns: { ...RESIDENT_NAME_SELECT, supportLevel: true },
        },
        housingUnit: {
          columns: { code: true, address: true },
        },
        checkIns: {
          orderBy: [desc(satisfactionCheckIn.createdAt)],
          limit: 1,
          columns: {
            createdAt: true,
            overallSatisfaction: true,
            concerns: true,
          },
        },
      },
      // Overdue is about the placements nobody looked at for longest: oldest first.
      orderBy: [overdueOnly ? asc(placement.startDate) : desc(placement.startDate)],
      limit: 200,
    }),
    // Aggregate tab counts by status (single query instead of fetching all rows)
    db
      .select({ status: placement.status, count: count() })
      .from(placement)
      .where(inWorld)
      .groupBy(placement.status),
    // Average satisfaction across all placements with a rating set
    db
      .select({ avg: avg(placement.satisfactionRating) })
      .from(placement)
      .where(and(inWorld, isNotNull(placement.satisfactionRating))),
    // Count of placements that ended due to conflict
    db.$count(placement, and(inWorld, eq(placement.endReason, 'CONFLICT'))),
  ])

  const statusCounts = statusGroups.reduce<Record<string, number>>((acc, g) => {
    acc[g.status] = g.count
    return acc
  }, {})
  const totalPlacements = statusGroups.reduce((sum, g) => sum + g.count, 0)
  const activeCount = statusCounts.ACTIVE ?? 0

  // avg() comes back as string | null from node-postgres
  const avgSatisfactionRaw = avgSatisfactionAgg[0]?.avg ?? null

  const stats = {
    total: totalPlacements,
    active: activeCount,
    ended: totalPlacements - activeCount,
    avgSatisfaction: avgSatisfactionRaw !== null ? Math.round(Number(avgSatisfactionRaw)) : null,
    conflictEnds: conflictEndsCount,
  }

  // Typed text narrows the loaded placements, typos and all.
  const queryMatches = new Set(
    searchText(placements, query, [
      ...residentSearchFields((p: (typeof placements)[number]) => p.resident),
      { name: 'unit', get: (p) => p.housingUnit.code },
      { name: 'address', get: (p) => p.housingUnit.address },
    ]),
  )

  const filteredPlacements = placements.filter((placement) => {
    const matchesQuery = queryMatches.has(placement)

    const lastCheckIn = placement.checkIns?.[0]
    const daysSinceCheckIn = lastCheckIn ? daysSinceCeil(lastCheckIn.createdAt) : null
    const supportLevel = placement.resident.supportLevel || 'STANDARD'
    const checkInIntervalDays = getCheckInInterval(supportLevel)
    const isOverdue =
      placement.status === 'ACTIVE' &&
      (daysSinceCheckIn === null
        ? daysSinceCeil(placement.startDate) > checkInIntervalDays
        : daysSinceCheckIn > checkInIntervalDays)

    const matchesOverdue = !overdueOnly || isOverdue
    const matchesConflicts = !conflictsOnly || placement.endReason === 'CONFLICT'

    return matchesQuery && matchesOverdue && matchesConflicts
  })
  const hasActiveFilters = Boolean(query || overdueOnly || conflictsOnly)
  const filterView = listkitFilterBar({
    path: '/placements',
    params,
    spec: LIST_SPEC,
    query: listQuery,
    search: { label: 'Suche', placeholder: PLACEMENT_LIST_LABELS.searchPlaceholder },
    facets: [
      {
        key: 'status',
        label: 'Status',
        implicit: 'active',
        options: [
          { value: 'active', label: UI_LABELS.active, count: stats.active },
          { value: 'ended', label: UI_LABELS.ended, count: stats.ended },
          { value: 'all', label: UI_LABELS.all, count: stats.total },
        ],
      },
      {
        key: 'overdue',
        label: PLACEMENT_LIST_LABELS.filterOverdue,
        display: 'toggle',
        options: [{ value: '1', label: PLACEMENT_LIST_LABELS.filterOverdue }],
      },
      {
        key: 'conflicts',
        label: PLACEMENT_LIST_LABELS.filterConflicts,
        display: 'toggle',
        options: [{ value: '1', label: PLACEMENT_LIST_LABELS.filterConflicts }],
      },
    ],
  })

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={PLACEMENT_LIST_LABELS.title}
          actions={
            <>
              <a href="/api/export/placements" className="btn-ghost">
                {PLACEMENT_LIST_LABELS.export}
              </a>
              <Link href="/matching" className="btn-primary">
                {PLACEMENT_LIST_LABELS.newPlacement}
              </Link>
            </>
          }
        />
      </div>

      {/* Stats */}
      <div className="mb-6">
        <StatStrip>
          <StatCard label={UI_LABELS.active} value={stats.active} />
          <StatCard label={UI_LABELS.ended} value={stats.ended} />
          <StatCard
            label={DASHBOARD_LABELS.analyticsAvgSatisfaction}
            value={
              stats.avgSatisfaction
                ? `${SATISFACTION_EMOJIS[stats.avgSatisfaction - 1]} ${stats.avgSatisfaction}/5`
                : '-'
            }
          />
          <StatCard
            label={DASHBOARD_LABELS.analyticsConflictEnded}
            value={stats.conflictEnds}
            trend={stats.conflictEnds > 0 ? 'warning' : 'neutral'}
          />
        </StatStrip>
      </div>

      <FilterBar className="mb-6" labels={STAFF_FILTER_LABELS} view={filterView} />

      {/* Placements List */}
      {filteredPlacements.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-ui-muted mb-4">
            {hasActiveFilters
              ? 'Keine Platzierungen passen zu den aktuellen Filtern.'
              : statusFilter === 'active'
                ? PLACEMENT_LIST_LABELS.emptyActive
                : statusFilter === 'ended'
                  ? PLACEMENT_LIST_LABELS.emptyEnded
                  : PLACEMENT_LIST_LABELS.emptyAll}
          </p>
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            {hasActiveFilters ? (
              <Link href={filterView.clearHref ?? '/placements'} className="btn-outline">
                {PLACEMENT_LIST_LABELS.filterReset}
              </Link>
            ) : null}
            <Link href="/matching" className="btn-primary">
              {PLACEMENT_LIST_LABELS.createPlacement}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="sheet">
            {filteredPlacements.slice(0, shown).map((placement) => (
              <PlacementRow key={placement.id} placement={placement} />
            ))}
          </div>
          <ShowMore
            path="/placements"
            params={params}
            shown={shown}
            total={filteredPlacements.length}
          />
        </>
      )}
    </div>
  )
}

interface PlacementRowData {
  id: string
  status: string
  startDate: Date | string
  endDate: Date | string | null
  satisfactionRating: number | null
  endReason: string | null
  residentId: string
  housingUnitId: string
  resident: NamedResident & { supportLevel: string | null }
  housingUnit: { code: string; address: string }
  checkIns: {
    createdAt: Date | string
    overallSatisfaction: number
    concerns: string | null
  }[]
}

function PlacementRow({ placement }: { placement: PlacementRowData }) {
  const daysSinceStart = daysSinceCeil(placement.startDate)

  // Check-in status for active placements
  const lastCheckIn = placement.checkIns?.[0]
  const daysSinceCheckIn = lastCheckIn ? daysSinceCeil(lastCheckIn.createdAt) : null

  // Check-in frequency based on support level (from resident)
  const supportLevel = placement.resident.supportLevel || 'STANDARD'
  const checkInIntervalDays = getCheckInInterval(supportLevel)
  const isCheckInOverdue =
    placement.status === 'ACTIVE' &&
    (daysSinceCheckIn === null
      ? daysSinceStart > checkInIntervalDays
      : daysSinceCheckIn > checkInIntervalDays)

  const isActive = placement.status === 'ACTIVE'
  return (
    <SheetLink
      href={`/residents/${placement.residentId}?tab=housing`}
      leading={
        <span className="avatar shrink-0" aria-hidden="true">
          {residentInitials(placement.resident)}
        </span>
      }
      title={residentName(placement.resident)}
      detail={[
        placement.housingUnit.code,
        isActive
          ? `${PLACEMENT_LIST_LABELS.since} ${formatDate(placement.startDate)}`
          : `${formatDate(placement.startDate)} – ${placement.endDate ? formatDate(placement.endDate) : ''}`,
        placement.endReason ? getLabel(END_REASON_LABELS, placement.endReason) : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      trailing={
        isCheckInOverdue ? (
          <span className="badge badge-pending">{PLACEMENT_LIST_LABELS.checkInDue}</span>
        ) : !isActive ? (
          <span className="badge badge-ended">
            {getLabel(PLACEMENT_STATUS_LABELS, placement.status)}
          </span>
        ) : undefined
      }
    />
  )
}
