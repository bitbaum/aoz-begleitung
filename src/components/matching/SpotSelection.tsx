import { Glyph } from '@/components/ui/Glyph'
import type { Resident, Placement, PlacementSpot } from '@/lib/db'
import type { ApartmentConflict } from '@/lib/compatibility/types'
import type { MatchResult } from '@/lib/matching/types'
import { placeResident } from '@/lib/actions/matching'
import {
  SPOT_TYPE_LABELS,
  SPOT_TYPE_ICONS,
  getEligibleSpotTypes,
} from '@/lib/config/placement-spots'
import { MATCHING_LABELS } from '@/lib/constants'
import { residentName } from '@/lib/utils/resident-name'

type SpotWithPlacements = PlacementSpot & { placements: Placement[] }

interface Props {
  spots: SpotWithPlacements[]
  resident: Resident
  match: MatchResult
  /** The best unit offers the filled button; the others stay quiet. */
  primary?: boolean
}

export function SpotSelection({ spots, resident, match, primary }: Props) {
  const eligibleTypes = getEligibleSpotTypes(
    resident.hasMedicalDocumentation,
    resident.medicalDocType,
  )

  const availableSpots = spots.filter(
    (spot) => spot.placements.length === 0 && spot.status === 'AVAILABLE',
  )

  const eligibleSpots = availableSpots.filter(
    (spot) =>
      eligibleTypes.includes(spot.type) &&
      (!spot.requiresMedicalDocs || resident.hasMedicalDocumentation),
  )
  const ineligibleSpots = availableSpots.filter(
    (spot) =>
      !eligibleTypes.includes(spot.type) ||
      (spot.requiresMedicalDocs && !resident.hasMedicalDocumentation),
  )

  if (availableSpots.length === 0) {
    return (
      <p className="text-sm text-ui-muted text-center py-2">{MATCHING_LABELS.noSpotsAvailable}</p>
    )
  }

  return (
    <fieldset className="divide-y divide-ui-border">
      <legend className="text-xs font-medium text-ui-muted ">{MATCHING_LABELS.selectSpot}</legend>

      {eligibleSpots.length === 0 && (
        <p className="text-xs text-status-warning-text mb-2" role="alert">
          <Glyph name="alert" /> {MATCHING_LABELS.noSuitableSpots}
          {!resident.hasMedicalDocumentation && ` ${MATCHING_LABELS.medDocsMissing}`}
        </p>
      )}

      {eligibleSpots.map((spot, index) => {
        const hasBlockingConflicts =
          match.apartmentFit?.conflicts.some((c: ApartmentConflict) => c.severity === 'BLOCKING') ||
          false
        const fitScore = match.apartmentFit?.fitScore || 100
        const spotName = spot.label || spot.code

        return (
          <form key={spot.id} action={placeResident} className="flex items-center gap-3 py-2">
            <input type="hidden" name="residentId" value={resident.id} />
            <input type="hidden" name="housingUnitId" value={match.unit.id} />
            <input type="hidden" name="spotId" value={spot.id} />
            <input type="hidden" name="apartmentFitScore" value={fitScore} />
            <input type="hidden" name="hasBlockingConflicts" value={String(hasBlockingConflicts)} />
            <div className="flex min-w-0 flex-1 items-center gap-3 text-ui-muted">
              <span aria-hidden="true">
                <Glyph
                  name={SPOT_TYPE_ICONS[spot.type as keyof typeof SPOT_TYPE_ICONS]}
                  className="h-5 w-5"
                />
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium text-ui-text">{spotName}</p>
                <p className="text-xs text-ui-muted">
                  {SPOT_TYPE_LABELS[spot.type as keyof typeof SPOT_TYPE_LABELS]}
                </p>
              </div>
            </div>
            <button
              type="submit"
              className={`${primary && index === 0 ? 'btn-primary' : 'btn-outline'} ${
                hasBlockingConflicts ? 'opacity-50 cursor-not-allowed bg-ui-muted' : ''
              }`}
              disabled={hasBlockingConflicts}
              aria-label={
                hasBlockingConflicts
                  ? `${spotName} ${MATCHING_LABELS.blocked.toLowerCase()}`
                  : `${residentName(resident)} in ${spotName} ${MATCHING_LABELS.place.toLowerCase()}`
              }
            >
              {hasBlockingConflicts
                ? MATCHING_LABELS.blocked
                : fitScore < 50
                  ? MATCHING_LABELS.placeLowCompat
                  : MATCHING_LABELS.place}
            </button>
          </form>
        )
      })}

      {ineligibleSpots.length > 0 && (
        <details className="text-xs text-ui-muted">
          <summary className="cursor-pointer hover:text-ui-muted">
            {MATCHING_LABELS.moreUnsuitableSpots(ineligibleSpots.length)}
          </summary>
          <div className="mt-2 space-y-1 pl-2">
            {ineligibleSpots.map((spot, index) => (
              <div key={spot.id} className="flex items-center gap-2 opacity-50">
                <span aria-hidden="true">
                  <Glyph
                    name={SPOT_TYPE_ICONS[spot.type as keyof typeof SPOT_TYPE_ICONS]}
                    className="h-5 w-5"
                  />
                </span>
                <span>{spot.label || spot.code}</span>
                <span className="text-status-warning-text">
                  {spot.requiresMedicalDocs && !resident.hasMedicalDocumentation
                    ? MATCHING_LABELS.medDocsRequired
                    : MATCHING_LABELS.notAuthorized}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
    </fieldset>
  )
}
