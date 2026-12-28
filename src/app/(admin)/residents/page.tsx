import { BRAND } from '@/lib/config/brand'
import type { Metadata } from 'next'
import { db, resident, placement, incident, satisfactionCheckIn, clientGroup } from '@/lib/db'
import { eq, and, gte, inArray, desc, asc, count, sql } from 'drizzle-orm'
import { EMPTY_STATE_LABELS, RESIDENT_LIST_LABELS } from '@/lib/constants'

export const metadata: Metadata = { title: BRAND.clientTermPlural }
import { getDateDaysAgo, daysSinceCeil } from '@/lib/utils'
import { ClientBoard } from '@/components/residents/ClientBoard'
import type { ClientBoardItem } from '@/components/residents/ClientBoard'
import { inOrderOf, mostUrgentResidents, searchResidents } from '@/lib/residents/list'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'
import { ButtonLink } from '@/components/ui/Button'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { getCheckInInterval } from '@/lib/config/checkin-intervals'
import { getCurrentUser, requirePermission } from '@/lib/auth'
import { residentScopeFilter } from '@/lib/auth/site-access'
import { residentWorldFilter, userIdInWorld } from '@/lib/simulation/world'
import {
  NARROWEST_CAPABILITIES,
  hasPermission,
  type StaffCapabilities,
  type StaffPermission,
} from '@/lib/auth/role-policy'
import type { GoalId } from '@/lib/config/goals'
import { getMyResidentIds } from '@/lib/actions/care'
import { seatsOfRole } from '@/lib/config/care'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import {
  activeClientFilterCount,
  clientFilterDefaults,
  clientFilterWhere,
  effectiveClientFilters,
  encodeClientFilters,
  parseClientFilterParams,
  placedClientsWhere,
  savableClientFilters,
  unplacedClientsWhere,
  type ClientFilterState,
} from '@/lib/config/client-filters'
import { loadClientFilterOptionSources } from '@/lib/client-groups/options'
import {
  groupMembersWhere,
  mayManageClientGroup,
  parseGroupFilters,
} from '@/lib/client-groups/resolve'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { clientFilterBarView } from '@/components/residents/client-filter-view'
import {
  ClientGroupChips,
  ManageClientGroup,
  SaveClientGroup,
  type ClientGroupChip,
} from '@/components/residents/ClientGroups'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function single(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? ''
}

export default async function ResidentsListPage({ searchParams }: Props) {
  const params = await searchParams
  const shown = shownRows(params)
  const q = single(params.q)
  const groupParam = single(params.group)
  // `?filter=mine|all` was the board's old "Meine / Alle" toggle; it is the
  // Zuständig filter now, and old links keep working.
  const legacySeat = single(params.filter)
  const fromUrl = parseClientFilterParams(
    params.seat === undefined && (legacySeat === 'mine' || legacySeat === 'all')
      ? { ...params, seat: legacySeat }
      : params,
  )

  await requirePermission('residents:read')

  const now = new Date()

  // Get current user for "my clients" filter and role-contextual content
  const currentUser = await getCurrentUser()
  // Narrowest subject for the render between session expiry and the redirect
  // that replaces it — showing less is the safe direction to be wrong in.
  const viewer: StaffCapabilities = currentUser ?? NARROWEST_CAPABILITIES
  const viewerRole = viewer.role
  const viewerSeats: readonly string[] = seatsOfRole(viewerRole)

  // The NAV is permission-filtered; the PAGES were not, so a Jobcoach was
  // offered "+ Klient*in", "Matching starten", export and the CSV importer —
  // four controls their role cannot use. Clicking one produced a generic
  // "Etwas ist schiefgelaufen … erneut versuchen", so the app looked broken
  // rather than out of scope. Offering an action is a promise; these are the
  // ones the role can actually keep.
  const can = (permission: StaffPermission) => hasPermission(viewer, permission)

  // Which PLACES this viewer covers. Null for ALL_UNITS — everyone, until
  // somebody is deliberately narrowed — so the `and()` below adds nothing and
  // the common query is unchanged.
  //
  // Read from `currentUser`, not from `viewer`: the NARROWEST_CAPABILITIES
  // fallback describes a care role only, and inventing a site restriction for
  // an expiring session would hide people for a reason that has nothing to do
  // with sites.
  //
  // The viewer's WORLD rides along: a real colleague never lists an invented
  // client, a /demo persona never lists a real one. @see lib/simulation/world.ts
  const siteFilter = and(
    currentUser ? (residentScopeFilter(currentUser) ?? undefined) : undefined,
    residentWorldFilter(currentUser),
  )

  // Whether "Meine Klient*innen" means anything for this viewer decides the
  // Zuständig default — asked before the list query, because it shapes it.
  const myResidentIds = currentUser ? await getMyResidentIds(currentUser.id) : []
  const viewerHasCaseload = myResidentIds.length > 0
  const defaults = clientFilterDefaults({ viewerHasCaseload })
  const filters = effectiveClientFilters(fromUrl, defaults)
  const stand = filters.stand ?? 'active'

  const residentsWhere = and(
    siteFilter ?? undefined,
    clientFilterWhere(filters, { viewerId: currentUser?.id ?? '', now }),
  )

  const tabWhere = and(
    siteFilter ?? undefined,
    clientFilterWhere({ ...filters, stand: 'all' }, { viewerId: currentUser?.id ?? '', now }),
  )

  // Who is on this page comes first; their details are read for them alone.
  const found = q ? await searchResidents(residentsWhere, q) : null
  const listedIds = found
    ? found.slice(0, shown)
    : await mostUrgentResidents(residentsWhere, shown, now)

  const [
    listed,
    statusGroups,
    placedCount,
    unplacedCount,
    unplacedEverywhere,
    incidentGroups,
    optionSources,
    groupRows,
  ] = await Promise.all([
    db.query.resident.findMany({
      where: and(siteFilter ?? undefined, inArray(resident.id, listedIds)),
      columns: {
        ...RESIDENT_NAME_SELECT,
        ageRange: true,
        gender: true,
        status: true,
        supportLevel: true,
        languages: true,
        createdAt: true,
        // Selected EXPLICITLY, and the compiler is not the reason it is
        // here: drizzle's relational result types are degraded by the
        // schema's circular table references, so omitting this column type
        // -checks cleanly and then renders `undefined` — falsy — hiding the
        // "Platzhalter" marker on every seeded row while looking perfectly
        // healthy. Same shape as the under-selection bug that printed a
        // client's code instead of their name.
        isPlaceholder: true,
      },
      with: {
        placements: {
          where: eq(placement.status, 'ACTIVE'),
          columns: { startDate: true },
          with: {
            housingUnit: { columns: { code: true } },
            checkIns: {
              orderBy: [desc(satisfactionCheckIn.createdAt)],
              limit: 1,
              columns: { createdAt: true },
            },
          },
        },
        careAssignments: {
          columns: { role: true },
          with: {
            staff: { columns: { name: true } },
          },
        },
        goals: { columns: { goal: true } },
        careAttributes: {
          columns: { key: true, value: true, domain: true },
        },
      },
    }),
    // Tab counts under the SAME filters as the list, minus the tab itself: a
    // chip reading "Aktuell 113" above 26 people describes another list.
    db
      .select({ status: resident.status, count: count() })
      .from(resident)
      .where(tabWhere)
      .groupBy(resident.status),
    // Placed / unplaced come from the PLACEMENT, not the status flag — the
    // same definition the tabs filter by and the tiles count rows by.
    // @see placementStand in config/resident-status.ts
    db.$count(resident, and(tabWhere, placedClientsWhere())),
    db.$count(resident, and(tabWhere, unplacedClientsWhere())),
    // The matching banner is a call to action, not a description of the list:
    // it counts everyone the viewer covers.
    db.$count(resident, and(siteFilter ?? undefined, unplacedClientsWhere())),
    // Recent interpersonal incidents per subject (a filtered
    // `_count.incidentsAsSubject` select — the query API has no filtered
    // relation count, so it is one grouped query joined in application code)
    db
      .select({ subjectId: incident.subjectId, count: count() })
      .from(incident)
      .where(
        and(
          inArray(incident.subjectId, listedIds),
          gte(incident.date, getDateDaysAgo(30)),
          eq(incident.category, 'INTERPERSONAL'),
        ),
      )
      .groupBy(incident.subjectId),
    loadClientFilterOptionSources(currentUser, viewerHasCaseload, filters.unit),
    db
      .select({
        id: clientGroup.id,
        name: clientGroup.name,
        description: clientGroup.description,
        filters: clientGroup.filters,
        createdByUserId: clientGroup.createdByUserId,
      })
      .from(clientGroup)
      // A saved group belongs to its author's world (same rule as its actions).
      .where(userIdInWorld(currentUser, clientGroup.createdByUserId))
      .orderBy(asc(clientGroup.name)),
  ])

  const residents = inOrderOf(listedIds, listed)

  const incidentCountByResident = new Map(incidentGroups.map((g) => [g.subjectId, g.count]))

  const statusCounts = statusGroups.reduce<Record<string, number>>((acc, g) => {
    acc[g.status] = g.count
    return acc
  }, {})

  const stats = {
    total: statusGroups.reduce((sum, g) => sum + g.count, 0),
    inCare: IN_CARE_RESIDENT_STATUSES.reduce((sum, status) => sum + (statusCounts[status] ?? 0), 0),
    placed: placedCount,
    archived: statusCounts.EXITED ?? 0,
    unplaced: unplacedCount,
  }

  // Compute check-in status and assemble ClientBoardItem for each resident
  const clientBoardItems: ClientBoardItem[] = (residents as any[]).map((r) => {
    const placement = r.placements?.[0]
    const intervalDays = getCheckInInterval(r.supportLevel)
    let daysSinceCheckIn: number | null = null

    if (placement) {
      const lastCheckIn = placement.checkIns?.[0]
      daysSinceCheckIn = lastCheckIn
        ? daysSinceCeil(lastCheckIn.createdAt, now)
        : daysSinceCeil(placement.startDate, now)
    }

    return {
      id: r.id,
      code: r.code,
      displayName: r.displayName,
      // Carried through by hand because the map above casts to `any[]`, which
      // switches off exactly the protection `isPlaceholder: boolean` was made
      // required for. The marker was added to ResidentsList, type-checked
      // green, and still did not appear on the live site — this board is the
      // DEFAULT view and the cast let it through without the field.
      isPlaceholder: r.isPlaceholder,
      ageRange: r.ageRange,
      gender: r.gender,
      status: r.status,
      supportLevel: r.supportLevel ?? 'STANDARD',
      languages: r.languages,
      createdAt: r.createdAt,
      placements: r.placements ?? [],
      careSeats: r.careAssignments ?? [],
      careAttributes: (r.careAttributes ?? []).filter(
        (a: { domain: string }) => viewerSeats.length === 0 || viewerSeats.includes(a.domain),
      ),
      goals: (r.goals ?? []).map((row: { goal: GoalId }) => row.goal),
      incidentCount: incidentCountByResident.get(r.id) ?? 0,
      daysSinceCheckIn,
      checkInIntervalDays: intervalDays,
    }
  })

  // ── URLs: every link is a filter state encoded against the page defaults,
  // so a filtered list is a shareable link and a clean one stays clean.
  const hrefFor = (state: ClientFilterState, extra: Record<string, string> = {}) => {
    const search = encodeClientFilters(state, defaults)
    for (const [key, value] of Object.entries(extra)) if (value) search.set(key, value)
    const query = search.toString()
    return query ? `/residents?${query}` : '/residents'
  }
  const currentHref = hrefFor(filters, { q })
  const resetHref = hrefFor({ ...defaults, stand }, { q })
  // Everyone in the current tab: the way out of an empty filtered list.
  const everyoneHref = hrefFor({ stand, seat: 'all' })
  const activeCount = activeClientFilterCount(filters, defaults)

  const standCounts: Record<string, number> = {
    active: stats.inCare,
    placed: stats.placed,
    unplaced: stats.unplaced,
    archived: stats.archived,
    all: stats.total,
  }
  const total = found ? found.length : standCounts[stand]
  const listedUnplaced = found
    ? await db.$count(
        resident,
        and(sql`${resident.id} = any(${sql.param(found)})`, unplacedClientsWhere()),
      )
    : stand === 'placed' || stand === 'archived'
      ? 0
      : stats.unplaced

  // ── Saved groups: one chip each, the count resolved now, for this viewer
  const groupChips: ClientGroupChip[] = await Promise.all(
    groupRows.map(async (row) => {
      const parsed = parseGroupFilters(row.filters)
      const memberCount =
        parsed.success && currentUser
          ? await db.$count(resident, groupMembersWhere(parsed.data, currentUser, now))
          : null
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        href: parsed.success ? hrefFor(parsed.data, { group: row.id }) : '/residents',
        memberCount,
        active: row.id === groupParam,
        manageable: currentUser ? mayManageClientGroup(currentUser, row) : false,
      }
    }),
  )
  const openGroup = groupChips.find((g) => g.active) ?? null
  const hasFilteredOut = q !== '' || activeCount > 0 || filters.seat === 'mine'

  return (
    <PageShell>
      <PageHeader
        title={BRAND.clientTermPlural}
        description={RESIDENT_LIST_LABELS.summary(total, listedUnplaced)}
        actions={
          <>
            {can('export:read') && (
              <ButtonLink href="/api/export/residents" variant="outline">
                {RESIDENT_LIST_LABELS.export}
              </ButtonLink>
            )}
            {can('residents:write') && (
              <ButtonLink href="/residents/access" variant="outline">
                Zugänge verteilen
              </ButtonLink>
            )}
            {can('import:write') && (
              <ButtonLink href="/residents/import" variant="outline">
                Liste laden
              </ButtonLink>
            )}
            {can('residents:write') && (
              <ButtonLink href="/residents/new">{RESIDENT_LIST_LABELS.addResident}</ButtonLink>
            )}
          </>
        }
      />

      <FilterBar
        labels={STAFF_FILTER_LABELS}
        view={clientFilterBarView({
          filters,
          defaults,
          optionSources,
          q,
          searchPlaceholder: 'Suche nach Name oder Code…',
          standCounts,
          hrefFor,
        })}
      >
        {activeCount > 0 && !openGroup && (
          <SaveClientGroup
            filtersJson={JSON.stringify(savableClientFilters(filters))}
            currentHref={currentHref}
          />
        )}
      </FilterBar>

      <ClientGroupChips groups={groupChips} />
      {openGroup?.manageable && <ManageClientGroup group={openGroup} afterDeleteHref={resetHref} />}

      {can('placements:write') && stand !== 'archived' && unplacedEverywhere > 0 && (
        <div className="card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-medium text-ui-text">
              {RESIDENT_LIST_LABELS.unplacedBanner(unplacedEverywhere)}
            </p>
            <p className="text-sm text-ui-muted">{RESIDENT_LIST_LABELS.unplacedBannerDesc}</p>
          </div>
          <ButtonLink href="/matching" variant="primary">
            {RESIDENT_LIST_LABELS.startMatching}
          </ButtonLink>
        </div>
      )}

      {residents.length === 0 ? (
        <EmptyState
          title={
            q
              ? `${RESIDENT_LIST_LABELS.emptyFiltered} («${q}»)`
              : hasFilteredOut
                ? RESIDENT_LIST_LABELS.emptyFiltered
                : stand === 'archived'
                  ? RESIDENT_LIST_LABELS.emptyArchived
                  : EMPTY_STATE_LABELS.noResidents
          }
          action={
            hasFilteredOut ? (
              <ButtonLink href={everyoneHref} variant="outline">
                {RESIDENT_LIST_LABELS.filterReset}
              </ButtonLink>
            ) : stand !== 'archived' && can('residents:write') ? (
              <ButtonLink href="/residents/new">{RESIDENT_LIST_LABELS.emptyFirst}</ButtonLink>
            ) : null
          }
        />
      ) : (
        <>
          <ClientBoard clients={clientBoardItems} viewerRole={viewerRole} />
          <ShowMore
            path="/residents"
            params={params}
            shown={clientBoardItems.length}
            total={total}
          />
        </>
      )}
    </PageShell>
  )
}
