import { unitName } from '@/lib/utils/unit-name'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { and, eq } from 'drizzle-orm'
import { MatchResultsPanel } from '@/components/matching/MatchResultsPanel'
import { ResidentSelectorPanel } from '@/components/matching/ResidentSelectorPanel'
import { UnitModePanel } from '@/components/matching/UnitModePanel'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { SheetLink } from '@/components/ui/Sheet'
import { LIST_PAGE, ShowMore, shownRows } from '@/components/ui/ShowMore'
import { requirePermission } from '@/lib/auth'
import { BRAND } from '@/lib/config/brand'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { EMPTY_STATE_LABELS, MATCHING_LABELS } from '@/lib/constants'
import { db, housingUnit, placement, resident } from '@/lib/db'
import {
  listFreeHomes,
  loadHomes,
  openHomes,
  withoutRoom,
  withRoom,
} from '@/lib/matching/candidates'
import { findHomesFor } from '@/lib/matching/find-homes'
import { findPeopleFor } from '@/lib/matching/find-people'
import { listPeopleToPlace, withHomes } from '@/lib/matching/people-list'
import { residentWorldFilter } from '@/lib/simulation/world'
import { residentName } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: 'Zimmer finden' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{
    resident?: string
    unit?: string
    new?: string
    q?: string
    mode?: string
    show?: string
  }>
}

export default async function MatchingPage({ searchParams }: Props) {
  const viewer = await requirePermission('placements:write')
  const params = await searchParams
  const query = (params.q || '').trim()
  const shown = shownRows(params)

  // People and homes of ONE world, the viewer's. @see lib/matching/candidates.ts
  const [unplaced, totalUnplaced, placed, anybody, selectedResident, selectedUnit] =
    await Promise.all([
      listPeopleToPlace(withoutRoom(viewer), query, shown),
      db.$count(resident, withoutRoom(viewer)),
      listPeopleToPlace(withRoom(viewer), query, LIST_PAGE).then(async (page) => ({
        ...page,
        people: await withHomes(page.people),
      })),
      db.query.resident.findFirst({ where: residentWorldFilter(viewer), columns: { id: true } }),
      params.resident
        ? db.query.resident
            .findFirst({
              where: and(eq(resident.id, params.resident), residentWorldFilter(viewer)),
              with: {
                placements: {
                  where: eq(placement.status, 'ACTIVE'),
                  with: { housingUnit: { columns: { id: true, code: true } } },
                  limit: 1,
                },
              },
            })
            .then((found) => found ?? null)
        : null,
      // One home chosen and nobody yet: «wer passt hierher».
      params.unit && !params.resident
        ? loadHomes(and(eq(housingUnit.id, params.unit), openHomes(viewer))).then(
            ([unit]) => unit ?? null,
          )
        : null,
    ])

  const [matches, unitMatches, freeHomes] = await Promise.all([
    selectedResident ? findHomesFor(viewer, selectedResident, DISPLAY_LIMITS.unitMatches) : [],
    selectedUnit
      ? findPeopleFor(
          viewer,
          selectedUnit,
          (match) => !match.apartmentFit.conflicts.some((c) => c.severity === 'BLOCKING'),
          DISPLAY_LIMITS.unitMatches,
        )
      : [],
    selectedResident || selectedUnit ? null : listFreeHomes(viewer, shown),
  ])

  const isNewResident = params.new === '1' && !!selectedResident
  const isUnitMode = !!selectedUnit && !selectedResident
  const fastMode =
    params.mode === 'fast' || (params.mode !== 'standard' && BRAND.features.matchingFastDefault)

  return (
    <PageShell>
      <PageHeader
        title={
          isUnitMode
            ? MATCHING_LABELS.whoFitsIn(selectedUnit?.code ?? '')
            : isNewResident
              ? MATCHING_LABELS.findUnit
              : MATCHING_LABELS.title
        }
        description={
          isUnitMode
            ? MATCHING_LABELS.findMatchingResidents(selectedUnit?.address ?? '')
            : isNewResident
              ? MATCHING_LABELS.step2SelectUnit(
                  selectedResident ? residentName(selectedResident) : '',
                )
              : selectedResident && selectedResident.placements.length > 0
                ? `${MATCHING_LABELS.whatIfCurrentPlacement(selectedResident.placements[0]?.housingUnit?.code ?? '')} ${MATCHING_LABELS.whatIfDesc}`
                : MATCHING_LABELS.findOptimalPlacement
        }
        actions={
          <Link href="/algorithm" className="btn-ghost">
            {EMPTY_STATE_LABELS.algorithmLink}
          </Link>
        }
      />

      {isNewResident && (
        <p className="alert-success" role="status">
          {MATCHING_LABELS.residentCreated(selectedResident ? residentName(selectedResident) : '')}{' '}
          {MATCHING_LABELS.newResidentBannerDesc}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left panel: Unplaced residents — pushed below results on mobile when results exist */}
        <div className={selectedResident || isUnitMode ? 'order-last lg:order-none' : undefined}>
          <div data-guide="matching">
            <ResidentSelectorPanel
              unplaced={unplaced}
              totalUnplaced={totalUnplaced}
              placed={placed}
              nobodyYet={!anybody}
              params={params}
            />
          </div>
        </div>

        {/* Right panel: Matches, Unit mode, or available units — floats to top on mobile when active */}
        <div
          data-guide="matching-homes"
          className={`card${selectedResident || isUnitMode ? ' order-first lg:order-none' : ''}`}
        >
          {isUnitMode && selectedUnit ? (
            <UnitModePanel selectedUnit={selectedUnit} unitMatches={unitMatches} />
          ) : selectedResident ? (
            <MatchResultsPanel
              selectedResident={selectedResident}
              matches={matches}
              isNewResident={isNewResident}
              fastMode={fastMode}
              searchQuery={params.q}
            />
          ) : freeHomes ? (
            <>
              <h2 className="text-lg font-semibold text-ui-text mb-2">
                {MATCHING_LABELS.availableUnitsTitle(freeHomes.total)}
              </h2>
              <p className="text-sm text-ui-muted mb-4">{MATCHING_LABELS.orSelectUnit}</p>
              <div className="-mx-5 divide-y divide-ui-border border-y border-ui-border">
                {freeHomes.homes.map((home) => (
                  <SheetLink
                    key={home.id}
                    href={`/matching?unit=${home.id}`}
                    title={unitName(home)}
                    detail={
                      home.wheelchairAccess
                        ? `${home.address} · ${MATCHING_LABELS.wheelchair}`
                        : home.address
                    }
                    trailing={
                      <span className="chip chip-success">
                        {MATCHING_LABELS.freeBeds(home.totalBeds - home.taken, home.totalBeds)}
                      </span>
                    }
                  />
                ))}
              </div>
              <ShowMore
                path="/matching"
                params={params}
                shown={freeHomes.homes.length}
                total={freeHomes.total}
              />
            </>
          ) : null}
        </div>
      </div>
    </PageShell>
  )
}
