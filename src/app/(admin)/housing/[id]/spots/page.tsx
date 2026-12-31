import { AnswerForm } from '@/components/ui/AnswerForm'
import { PendingButton } from '@/components/ui/PendingButton'
import { PageHeader } from '@/components/ui/Page'
import { Glyph } from '@/components/ui/Glyph'
import type { Metadata } from 'next'
import { db, housingUnit, placement, placementSpot } from '@/lib/db'
import { and, eq, asc } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import Link from '@/components/ui/Link'

export const metadata: Metadata = { title: 'Plätze verwalten' }
import { createSpot, createMultipleSpots } from '@/lib/actions'
import { SPOT_TYPE_LABELS, SPOT_TYPE_ICONS, SPOT_STATUS_LABELS } from '@/lib/config/placement-spots'
import { SpotActions } from '@/components/spots/SpotActions'
import { HOUSING_SPOTS_LABELS } from '@/lib/constants'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'
import { requirePermission } from '@/lib/auth'
import { unitWorldFilter } from '@/lib/simulation/world'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{
    new?: string
    created?: string
    createdMultiple?: string
    updated?: string
    deleted?: string
  }>
}

export default async function SpotManagementPage({ params, searchParams }: Props) {
  const viewer = await requirePermission('housing:write')
  const { id } = await params
  const { new: isNewUnit } = await searchParams

  // A unit of the other world answers 404, like an unknown id.
  const unit = await db.query.housingUnit.findFirst({
    where: and(eq(housingUnit.id, id), unitWorldFilter(viewer)),
    with: {
      spots: {
        with: {
          placements: {
            where: eq(placement.status, 'ACTIVE'),
            with: { resident: true },
          },
          childSpots: {
            with: {
              placements: {
                where: eq(placement.status, 'ACTIVE'),
                with: { resident: true },
              },
            },
          },
        },
        orderBy: [asc(placementSpot.code)],
      },
    },
  })

  if (!unit) {
    notFound()
  }

  // Separate containers (rooms) from standalone spots
  const rooms = unit.spots.filter((s) => s.type === 'ROOM')
  const standaloneSpots = unit.spots.filter((s) => s.type !== 'ROOM' && !s.parentSpotId)

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          backHref={`/housing/${id}`}
          backLabel={HOUSING_SPOTS_LABELS.backLink}
          title={isNewUnit ? HOUSING_SPOTS_LABELS.titleNew : HOUSING_SPOTS_LABELS.titleManage}
          description={`${unit.code} · ${unit.address}`}
          actions={
            isNewUnit && unit.spots.length > 0 ? (
              <Link href={`/housing/${id}`} className="btn-primary">
                {HOUSING_SPOTS_LABELS.doneBtn}
              </Link>
            ) : undefined
          }
        />
      </div>

      {/* Existing Spots */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold text-ui-text mb-4">
          {HOUSING_SPOTS_LABELS.existingTitle} ({unit.spots.length})
        </h2>

        {unit.spots.length === 0 ? (
          <div className="text-center py-8 text-ui-muted">
            <Glyph name="box" className="h-8 w-8 mb-2 block" />
            {HOUSING_SPOTS_LABELS.emptySpots}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Rooms with beds */}
            {rooms.map((room) => (
              <div key={room.id} className="tile overflow-hidden">
                <div className="bg-ui-subtle px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Glyph name={SPOT_TYPE_ICONS.ROOM} className="h-5 w-5 text-action" />
                    <div>
                      <h4 className="font-medium text-ui-text">{room.label || room.code}</h4>
                      <p className="text-sm text-ui-muted">
                        {room.squareMeters && `${room.squareMeters}m² · `}
                        {room.childSpots?.length || 0} Betten
                        {room.floor !== null && ` · ${room.floor}. Stock`}
                      </p>
                    </div>
                  </div>
                  <SpotActions spot={room} housingUnitId={id} />
                </div>
                <div className={room.childSpots?.length ? 'space-y-2 p-4' : 'hidden'}>
                  {room.childSpots?.map((bed) => (
                    <SpotRow key={bed.id} spot={bed} housingUnitId={id} compact />
                  ))}
                </div>
              </div>
            ))}

            {/* Standalone spots */}
            {standaloneSpots.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-ui-muted ">
                  {HOUSING_SPOTS_LABELS.standaloneSection}
                </h3>
                {standaloneSpots.map((spot) => (
                  <SpotRow key={spot.id} spot={spot} housingUnitId={id} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quick Add Section */}
      <div className="card mb-6">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-ui-text">
            {isNewUnit && unit.spots.length === 0
              ? HOUSING_SPOTS_LABELS.addTitleNew
              : HOUSING_SPOTS_LABELS.addTitle}
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Add Room with Beds */}
          <div className="tile p-4">
            <div className="mb-3">
              <h3 className="font-semibold text-status-success-text">
                {HOUSING_SPOTS_LABELS.roomGroupTitle}
              </h3>
            </div>
            <p className="text-xs text-ui-muted mb-4">{HOUSING_SPOTS_LABELS.roomGroupDesc}</p>
            <form action={createMultipleSpots} className="space-y-3">
              <input type="hidden" name="housingUnitId" value={id} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="field-room-code">
                    {HOUSING_SPOTS_LABELS.roomCodeLabel}
                  </label>
                  <input
                    id="field-room-code"
                    type="text"
                    name="roomCode"
                    required
                    placeholder={HOUSING_SPOTS_LABELS.roomCodePlaceholder}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="field-bed-count">
                    {HOUSING_SPOTS_LABELS.bedCountLabel}
                  </label>
                  <input
                    id="field-bed-count"
                    type="number"
                    inputMode="numeric"
                    name="bedCount"
                    required
                    min="1"
                    max="8"
                    defaultValue="2"
                    className="input"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="field-square-meters">
                    {HOUSING_SPOTS_LABELS.squareMetersLabel}
                  </label>
                  <input
                    id="field-square-meters"
                    type="number"
                    inputMode="numeric"
                    name="squareMeters"
                    step="0.1"
                    placeholder={HOUSING_SPOTS_LABELS.squareMetersPlaceholder}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="field-floor">
                    {HOUSING_SPOTS_LABELS.floorLabel}
                  </label>
                  <input
                    id="field-floor"
                    type="number"
                    inputMode="numeric"
                    name="floor"
                    min="-1"
                    max="20"
                    placeholder={HOUSING_SPOTS_LABELS.floorPlaceholder}
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="field-room-label">
                  {HOUSING_SPOTS_LABELS.labelField}
                </label>
                <input
                  id="field-room-label"
                  type="text"
                  name="roomLabel"
                  placeholder={HOUSING_SPOTS_LABELS.roomLabelPlaceholder}
                  className="input"
                />
              </div>
              <PendingButton className="btn-primary w-full min-h-[44px]">
                {HOUSING_SPOTS_LABELS.createRoomBtn}
              </PendingButton>
            </form>
          </div>

          {/* Add Single Spot */}
          <div className="tile p-4">
            <div className="mb-3">
              <h3 className="font-semibold text-ui-text">{HOUSING_SPOTS_LABELS.singleTitle}</h3>
            </div>
            <p className="text-xs text-ui-muted mb-4">{HOUSING_SPOTS_LABELS.singleDesc}</p>
            <AnswerForm action={createSpot} className="space-y-3" resetOnDone>
              <input type="hidden" name="housingUnitId" value={id} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="field-code">
                    {HOUSING_SPOTS_LABELS.codeLabel}
                  </label>
                  <input
                    id="field-code"
                    type="text"
                    name="code"
                    required
                    placeholder={HOUSING_SPOTS_LABELS.codePlaceholder}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="field-type">
                    {HOUSING_SPOTS_LABELS.typeLabel}
                  </label>
                  <select id="field-type" name="type" required className="input">
                    <option value="BED">{SPOT_TYPE_LABELS.BED}</option>
                    <option value="PRIVATE_ROOM">{SPOT_TYPE_LABELS.PRIVATE_ROOM}</option>
                    <option value="STUDIO">{SPOT_TYPE_LABELS.STUDIO}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="field-label">
                  {HOUSING_SPOTS_LABELS.labelField}
                </label>
                <input
                  id="field-label"
                  type="text"
                  name="label"
                  placeholder={HOUSING_SPOTS_LABELS.singleLabelPlaceholder}
                  className="input"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="field-square-meters-2">
                    {HOUSING_SPOTS_LABELS.squareMetersLabel}
                  </label>
                  <input
                    id="field-square-meters-2"
                    type="number"
                    inputMode="numeric"
                    name="squareMeters"
                    step="0.1"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="field-floor-2">
                    {HOUSING_SPOTS_LABELS.floorLabel}
                  </label>
                  <input
                    id="field-floor-2"
                    type="number"
                    inputMode="numeric"
                    name="floor"
                    className="input"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  name="requiresMedicalDocs"
                  value="true"
                  className="w-4 h-4 rounded border-ui-border-strong text-action"
                />
                <span className="text-sm text-ui-muted">
                  {HOUSING_SPOTS_LABELS.requiresMedDocs}
                </span>
              </label>
              <PendingButton className="btn-primary w-full min-h-[44px]">
                {HOUSING_SPOTS_LABELS.createSpotBtn}
              </PendingButton>
            </AnswerForm>
          </div>
        </div>
      </div>
    </div>
  )
}

interface SpotRowData {
  id: string
  code: string
  label: string | null
  type: string
  status: string
  requiresMedicalDocs: boolean
  placements?: { id: string; status: string; resident: NamedResident & { id: string } }[]
}

function SpotRow({
  spot,
  housingUnitId,
  compact = false,
}: {
  spot: SpotRowData
  housingUnitId: string
  compact?: boolean
}) {
  const activePlacement = spot.placements?.[0]
  const isOccupied = !!activePlacement
  const icon = SPOT_TYPE_ICONS[spot.type as keyof typeof SPOT_TYPE_ICONS] || 'pin'

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 rounded-lg border ${
        isOccupied || spot.status === 'AVAILABLE'
          ? 'border-ui-border'
          : 'border-ui-border bg-ui-subtle'
      } ${compact ? 'py-2' : ''}`}
    >
      <div className="flex items-center gap-3">
        <Glyph name={icon} className="h-5 w-5 text-action" />
        <div>
          <div className="flex items-center gap-2">
            <span className={`font-medium ${compact ? 'text-sm' : ''} text-ui-text`}>
              {spot.label || spot.code}
            </span>
            {spot.requiresMedicalDocs && (
              <span className="text-xs px-1.5 py-0.5 bg-action/10 text-action rounded">Med.</span>
            )}
          </div>
          {isOccupied ? (
            <Link
              href={`/residents/${activePlacement.resident.id}`}
              className="text-sm text-action hover:underline"
            >
              {residentName(activePlacement.resident)}
            </Link>
          ) : (
            <span className="text-sm text-ui-muted">
              {SPOT_STATUS_LABELS[spot.status as keyof typeof SPOT_STATUS_LABELS]}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-auto">
        {isOccupied ? (
          <span className="badge badge-ended">{HOUSING_SPOTS_LABELS.occupied}</span>
        ) : spot.status === 'AVAILABLE' ? (
          <span className="badge badge-success text-xs">{HOUSING_SPOTS_LABELS.available}</span>
        ) : (
          <span className="badge badge-pending text-xs">
            {SPOT_STATUS_LABELS[spot.status as keyof typeof SPOT_STATUS_LABELS]}
          </span>
        )}
        <SpotActions spot={spot} housingUnitId={housingUnitId} />
      </div>
    </div>
  )
}

// SpotActions moved to /src/components/spots/SpotActions.tsx
