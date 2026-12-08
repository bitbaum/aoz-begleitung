import type { Metadata } from 'next'
import { and, asc, eq, ne } from 'drizzle-orm'
import { db, housingUnit, placement, placementSpot, transferRequest } from '@/lib/db'
import { requirePermission } from '@/lib/auth'
import { residentIdInWorld, unitIdInWorld, unitWorldFilter } from '@/lib/simulation/world'
import { PageHeader } from '@/components/ui/Page'
import { idSchema } from '@/lib/validation/schemas'
import { flatmatesOf } from '@/lib/housing-ops/queries'
import { canCompleteTransferRequest } from '@/lib/housing-ops/transfer'
import { COMPLETE_TRANSFER_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { PAGE_TITLES } from '@/lib/constants'
import { CompleteTransferForm, type TransferUnitOption } from './CompleteTransferForm'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ request?: string; placement?: string }>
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

  const current = placementId
    ? await db.query.placement.findFirst({
        where: and(
          eq(placement.id, placementId),
          eq(placement.status, 'ACTIVE'),
          residentIdInWorld(viewer, placement.residentId),
        ),
        columns: { id: true, housingUnitId: true },
      })
    : null
  if (!blocked && !current) blocked = L.noPlacement

  const header = (
    <PageHeader
      title={L.pageTitle}
      description={L.pageDesc}
      backHref="/transfer-requests"
      backLabel={PAGE_TITLES.transferRequests}
    />
  )
  if (blocked || !current) {
    return (
      <div className="max-w-2xl space-y-6">
        {header}
        <p className="alert-info">{blocked}</p>
      </div>
    )
  }

  const [flatmates, units, spots] = await Promise.all([
    flatmatesOf(viewer, current.housingUnitId),
    db.query.housingUnit.findMany({
      where: and(
        ne(housingUnit.status, 'CLOSED'),
        ne(housingUnit.id, current.housingUnitId),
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

  // The person this is about first; flatmates can come along.
  const movers = flatmates
    .map((mate) => ({
      placementId: mate.placementId,
      name: mate.name,
      fixed: mate.placementId === current.id,
    }))
    .sort((a, b) => Number(b.fixed) - Number(a.fixed))

  return (
    <div className="max-w-2xl space-y-6">
      {header}
      <CompleteTransferForm
        requestId={requestId}
        movers={movers}
        units={unitOptions}
        defaultUnitId={
          defaultUnitId && unitOptions.some((u) => u.id === defaultUnitId) ? defaultUnitId : null
        }
      />
    </div>
  )
}
