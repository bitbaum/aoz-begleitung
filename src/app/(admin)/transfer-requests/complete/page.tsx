import type { Metadata } from 'next'
import { and, asc, eq, ne } from 'drizzle-orm'
import { db, housingUnit, placement, placementSpot, resident, transferRequest } from '@/lib/db'
import { requirePermission } from '@/lib/auth'
import {
  residentIdInWorld,
  residentWorldFilter,
  unitIdInWorld,
  unitWorldFilter,
} from '@/lib/simulation/world'
import { PageHeader } from '@/components/ui/Page'
import { idSchema } from '@/lib/validation/schemas'
import { flatmatesOf } from '@/lib/housing-ops/queries'
import { canCompleteTransferRequest, offeredMovers } from '@/lib/housing-ops/transfer'
import { linksOf } from '@/lib/housing-ops/resident-links'
import { isUnfinishedMove, type PlacementFact } from '@/lib/housing-ops/unfinished-moves'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import {
  COMPLETE_TRANSFER_LABELS as L,
  RESIDENT_LINK_LABELS as LINK,
  UNFINISHED_MOVE_LABELS as UNFINISHED,
} from '@/lib/constants/labels/housing-ops'
import { PAGE_TITLES } from '@/lib/constants'
import { CompleteTransferForm, type TransferUnitOption } from './CompleteTransferForm'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ request?: string; placement?: string; resident?: string }>
}

/**
 * Carrying a move out — from an approved request, or straight from a
 * placement. Who moves (one person or a household together), where (an
 * existing unit, or one created here), and the request closes itself.
 */
export default async function CompleteTransferPage({ searchParams }: Props) {
  // Every read below keeps to the viewer's world: a request, placement or
  // target unit of the other world reads as not there.
  const viewer = await requirePermission('placements:write')
  const params = await searchParams
  const requestId = idSchema.safeParse(params.request).success ? params.request! : null
  const placementParam = idSchema.safeParse(params.placement).success ? params.placement! : null
  const residentParam = idSchema.safeParse(params.resident).success ? params.resident! : null

  let placementId = placementParam
  let defaultUnitId: string | null = null
  let blocked: string | null = null

  if (requestId) {
    const request = await db.query.transferRequest.findFirst({
      where: and(
        eq(transferRequest.id, requestId),
        residentIdInWorld(viewer, transferRequest.residentId),
      ),
      columns: { status: true, currentPlacementId: true, targetUnitId: true },
    })
    if (!request || !canCompleteTransferRequest(request.status)) blocked = L.notApproved
    else {
      placementId = request.currentPlacementId
      defaultUnitId = request.targetUnitId
    }
  }

  // `?resident=` — the person themselves: their ACTIVE placement if they
  // have one, else a move left unfinished («Umzug nicht abgeschlossen»).
  let stranded: { id: string; name: string } | null = null
  if (!requestId && !placementId && residentParam) {
    const person = await db.query.resident.findFirst({
      where: and(eq(resident.id, residentParam), residentWorldFilter(viewer)),
      columns: { ...RESIDENT_NAME_SELECT, status: true },
      with: {
        placements: {
          columns: { id: true, status: true, endReason: true, startDate: true, endDate: true },
        },
      },
    })
    const placements = (person?.placements ?? []) as unknown as (PlacementFact & { id: string })[]
    const active = placements.find((p) => p.status === 'ACTIVE')
    if (!person) blocked = L.noPlacement
    else if (active) placementId = active.id
    else if (isUnfinishedMove(person.status, placements)) {
      stranded = { id: person.id, name: residentName(person) }
    } else blocked = UNFINISHED.notUnfinished
  }

  const current = placementId
    ? await db.query.placement.findFirst({
        where: and(
          eq(placement.id, placementId),
          eq(placement.status, 'ACTIVE'),
          residentIdInWorld(viewer, placement.residentId),
        ),
        columns: { id: true, housingUnitId: true, residentId: true },
      })
    : null
  if (!blocked && !current && !stranded) blocked = L.noPlacement

  const header = (
    <PageHeader
      title={L.pageTitle}
      description={stranded ? UNFINISHED.pageDesc : L.pageDesc}
      backHref="/transfer-requests"
      backLabel={PAGE_TITLES.transferRequests}
    />
  )
  if (blocked || (!current && !stranded)) {
    return (
      <div className="max-w-2xl space-y-6">
        {header}
        <p className="alert-info">{blocked}</p>
      </div>
    )
  }

  const moverId = current?.residentId ?? stranded!.id
  const currentUnitId = current?.housingUnitId ?? null
  const [flatmates, links, units, spots] = await Promise.all([
    currentUnitId ? flatmatesOf(viewer, currentUnitId) : Promise.resolve([]),
    linksOf(viewer, moverId),
    db.query.housingUnit.findMany({
      where: and(
        ne(housingUnit.status, 'CLOSED'),
        currentUnitId ? ne(housingUnit.id, currentUnitId) : undefined,
        unitWorldFilter(viewer),
      ),
      columns: { id: true, code: true, address: true },
      orderBy: [asc(housingUnit.code)],
    }),
    db
      .select({
        id: placementSpot.id,
        housingUnitId: placementSpot.housingUnitId,
        code: placementSpot.code,
        label: placementSpot.label,
      })
      .from(placementSpot)
      .where(
        and(
          eq(placementSpot.status, 'AVAILABLE'),
          ne(placementSpot.type, 'ROOM'),
          unitIdInWorld(viewer, placementSpot.housingUnitId),
        ),
      )
      .orderBy(asc(placementSpot.code)),
  ])

  const unitOptions: TransferUnitOption[] = units
    .map((unit) => ({
      ...unit,
      freeSpots: spots
        .filter((spot) => spot.housingUnitId === unit.id)
        .map((spot) => ({
          id: spot.id,
          label: spot.label ? `${spot.code} · ${spot.label}` : spot.code,
        })),
    }))
    .filter((unit) => unit.freeSpots.length > 0)

  // The person this is about first; flatmates and linked people can come
  // along — a linked person in the same flat pre-ticked. @see offeredMovers
  const self = flatmates.find((mate) => mate.placementId === current?.id)
  const movers = offeredMovers({
    mover: {
      residentId: moverId,
      name: self?.name ?? stranded?.name ?? '',
      placementId: current?.id ?? null,
      housingUnitId: currentUnitId,
      unitCode: null,
    },
    flatmates: flatmates.map((mate) => ({
      residentId: mate.residentId,
      name: mate.name,
      placementId: mate.placementId,
      housingUnitId: currentUnitId,
      unitCode: null,
    })),
    linked: links.map((link) => ({
      residentId: link.other.id,
      name: link.other.name,
      placementId: link.placementId,
      housingUnitId: link.housingUnitId,
      unitCode: link.unitCode,
      kindLabel: LINK.kinds[link.kind] ?? link.kind,
      hasLeft: link.hasLeft,
    })),
    labels: { livesElsewhere: LINK.livesElsewhere, notHoused: LINK.notHoused },
  })

  return (
    <div className="max-w-2xl space-y-6">
      {header}
      <CompleteTransferForm
        requestId={requestId}
        unfinishedMove={stranded !== null}
        movers={movers}
        units={unitOptions}
        defaultUnitId={
          defaultUnitId && unitOptions.some((u) => u.id === defaultUnitId) ? defaultUnitId : null
        }
      />
    </div>
  )
}
