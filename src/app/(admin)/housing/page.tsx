import type { Metadata } from 'next'
import { db, housingUnit, placement, incident } from '@/lib/db'
import { searchText } from '@/lib/search/text-search'
import { and, eq, inArray, gte, asc, count, sql } from 'drizzle-orm'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { getDateDaysAgo } from '@/lib/utils'
import { requirePermission } from '@/lib/auth'
import { placeableBeds } from '@/lib/config/capacity'
import { unitScopeFilter } from '@/lib/auth/site-access'
import { unitWorldFilter } from '@/lib/simulation/world'

export const metadata: Metadata = { title: 'Unterkünfte' }
import {
  EMPTY_STATE_LABELS,
  UI_LABELS,
  HOUSING_STATUS_LABELS,
  HOUSING_STAT_LABELS,
  PAGE_TITLES,
  HOUSING_LIST_LABELS,
} from '@/lib/constants'
import { HousingList } from '@/components/housing/HousingList'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const LIST_SPEC = urlSpec([{ key: 'view', options: ['active', 'archived', 'all'] }])

export default async function HousingListPage({ searchParams }: Props) {
  const params = await searchParams
  const shown = shownRows(params)
  const listQuery = parseListQuery(params, LIST_SPEC)
  const view = chosen(listQuery, 'view') ?? 'active'
  const q = listQuery.q

  const viewer = await requirePermission('housing:read')

  // Null for an ALL_UNITS viewer — everyone, until somebody is deliberately
  // narrowed — so the spread adds nothing and this issues exactly the query it
  // issued before the site axis existed.
  // The viewer's world rides along (real stock vs the simulated one). @see lib/simulation/world.ts
  const unitFilter = and(unitScopeFilter(viewer) ?? undefined, unitWorldFilter(viewer))

  const inView = and(
    unitFilter,
    view === 'active'
      ? inArray(housingUnit.status, ['AVAILABLE', 'FULL', 'MAINTENANCE'])
      : view === 'archived'
        ? eq(housingUnit.status, 'CLOSED')
        : undefined,
  )
  // Which homes are on this page comes first; the rest of each is read for them
  // alone. A caseworker who hears "Casa Harmonie" can type it, misspelt or not,
  // and finds it only among the units they may see.
  const found = q
    ? searchText(
        await db
          .select({
            id: housingUnit.id,
            code: housingUnit.code,
            nickname: housingUnit.nickname,
            address: housingUnit.address,
            buildingCode: housingUnit.buildingCode,
          })
          .from(housingUnit)
          .where(inView),
        q,
        [
          { name: 'code', get: (u) => u.code },
          { name: 'nickname', get: (u) => u.nickname },
          { name: 'address', get: (u) => u.address },
          { name: 'buildingCode', get: (u) => u.buildingCode },
        ],
      )
    : null

  // The order the list groups by: building, then unit; no building last.
  const listOrder = [
    sql`nullif(trim(${housingUnit.buildingCode}), '') nulls last`,
    asc(housingUnit.code),
  ]
  const listed =
    found?.slice(0, shown) ??
    (await db
      .select({ id: housingUnit.id })
      .from(housingUnit)
      .where(inView)
      .orderBy(...listOrder)
      .limit(shown))

  const [unitRows, byStatus, occupiedBeds] = await Promise.all([
    db.query.housingUnit.findMany({
      where: and(
        unitFilter ?? undefined,
        inArray(
          housingUnit.id,
          listed.map((unit) => unit.id),
        ),
      ),
      columns: {
        id: true,
        code: true,
        // The name the residents gave their own home. Without it the staff
        // list can only ever show DEMO-U05. @see lib/utils/unit-name.ts
        nickname: true,
        address: true,
        buildingCode: true,
        status: true,
        totalBeds: true,
        totalRooms: true,
        wheelchairAccess: true,
      },
      with: {
        placements: {
          where: eq(placement.status, 'ACTIVE'),
          columns: { id: true },
        },
        incidents: {
          where: and(
            gte(incident.date, getDateDaysAgo(30)),
            eq(incident.category, 'INTERPERSONAL'),
          ),
          columns: { id: true },
        },
      },
      orderBy: listOrder,
    }),
    // Tab counts and stats: unfiltered by VIEW (that is the point: the counts
    // describe every tab), but scoped to the viewer's units, or they would tell
    // a restricted viewer how many houses exist that they cannot open.
    db
      .select({
        status: housingUnit.status,
        units: count(),
        totalBeds: sql<number>`sum(${housingUnit.totalBeds})::int`,
      })
      .from(housingUnit)
      .where(unitFilter)
      .groupBy(housingUnit.status),
    db.$count(
      placement,
      and(
        eq(placement.status, 'ACTIVE'),
        inArray(
          placement.housingUnitId,
          db.select({ id: housingUnit.id }).from(housingUnit).where(unitFilter),
        ),
      ),
    ),
  ])

  // The query API has no filtered counts — the filtered
  // relations are fetched as id-only rows and counted here instead.
  const units = unitRows.map(({ placements, incidents, ...rest }) => ({
    ...rest,
    _count: { placements: placements.length, incidents: incidents.length },
  }))
  const unitsWith = (...statuses: string[]) =>
    byStatus.reduce((sum, row) => sum + (statuses.includes(row.status) ? row.units : 0), 0)

  const total = byStatus.reduce((sum, row) => sum + row.units, 0)
  const archived = unitsWith('CLOSED')
  const stats = {
    total,
    available: unitsWith('AVAILABLE'),
    full: unitsWith('FULL'),
    archived,
    // Placeable beds only. @see lib/config/capacity.ts
    totalBeds: placeableBeds(byStatus),
    occupiedBeds,
    visible: found
      ? found.length
      : view === 'active'
        ? total - archived
        : view === 'archived'
          ? archived
          : total,
  }
  const occupancyPercent =
    stats.totalBeds > 0
      ? Math.max(0, Math.min(100, Math.round((stats.occupiedBeds / stats.totalBeds) * 100)))
      : 0

  const filterView = listkitFilterBar({
    path: '/housing',
    params,
    spec: LIST_SPEC,
    query: listQuery,
    search: { label: 'Suche', placeholder: HOUSING_LIST_LABELS.searchPlaceholder },
    facets: [
      {
        key: 'view',
        label: 'Status',
        implicit: 'active',
        options: [
          { value: 'active', label: UI_LABELS.active, count: stats.total - stats.archived },
          { value: 'archived', label: UI_LABELS.archived, count: stats.archived },
          { value: 'all', label: UI_LABELS.all, count: stats.total },
        ],
      },
    ],
  })
  const clearSearchHref = filterView.active.find((a) => a.key === 'q')?.removeHref ?? '/housing'

  return (
    <PageShell>
      <PageHeader
        title={PAGE_TITLES.housing}
        description={`${stats.visible} sichtbar · ${stats.occupiedBeds}/${stats.totalBeds} Betten belegt`}
        actions={<ButtonLink href="/housing/new">{PAGE_TITLES.newHousing}</ButtonLink>}
      />

      <FilterBar labels={STAFF_FILTER_LABELS} view={filterView} />

      <StatStrip>
        <StatCard label={HOUSING_STAT_LABELS.total} value={stats.total} />
        <StatCard label={HOUSING_STATUS_LABELS.AVAILABLE} value={stats.available} />
        <StatCard label={HOUSING_STATUS_LABELS.FULL} value={stats.full} />
        <StatCard
          label={HOUSING_STAT_LABELS.occupancy}
          value={`${stats.occupiedBeds}/${stats.totalBeds}`}
          subtitle={`${occupancyPercent}%`}
        />
      </StatStrip>

      {units.length === 0 ? (
        <EmptyState
          title={
            q
              ? `${HOUSING_LIST_LABELS.emptyFiltered} («${q}»)`
              : view === 'archived'
                ? EMPTY_STATE_LABELS.noHousingArchived
                : EMPTY_STATE_LABELS.noHousing
          }
          action={
            q ? (
              <ButtonLink href={clearSearchHref} variant="outline">
                {HOUSING_LIST_LABELS.filterReset}
              </ButtonLink>
            ) : view !== 'archived' ? (
              <ButtonLink href="/housing/new">{EMPTY_STATE_LABELS.createHousingFirst}</ButtonLink>
            ) : null
          }
        />
      ) : (
        <>
          <HousingList
            units={units.map((u) => ({
              ...u,
              placementCount: u._count.placements,
              incidentCount: u._count.incidents,
            }))}
          />
          <ShowMore path="/housing" params={params} shown={units.length} total={stats.visible} />
        </>
      )}
    </PageShell>
  )
}
