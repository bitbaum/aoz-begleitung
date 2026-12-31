import { Glyph } from '@/components/ui/Glyph'
import { knownFactorsLabel } from '@/lib/compatibility/aggregate'
import Link from '@/components/ui/Link'
import type { MatchUnit, UnitMatch } from '@/lib/matching/types'
import { AGE_RANGE_LABELS, LANGUAGE_LABELS, MATCHING_LABELS, getLabel } from '@/lib/constants'
import { getScoreColorClass } from '@/lib/utils'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { residentInitials, residentName } from '@/lib/utils/resident-name'

interface Props {
  selectedUnit: MatchUnit
  unitMatches: UnitMatch[]
}

export function UnitModePanel({ selectedUnit, unitMatches }: Props) {
  const freeSpots = selectedUnit.spots?.filter((s) => s.status === 'AVAILABLE').length ?? 0
  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-ui-text">
            {MATCHING_LABELS.matchingResidents}
          </h2>
          <p className="text-sm text-ui-muted">
            {selectedUnit.placements.length}/{selectedUnit.totalBeds} {MATCHING_LABELS.occupied} ·{' '}
            {freeSpots} {MATCHING_LABELS.freeSpots(freeSpots)}
          </p>
        </div>
        <Link href="/matching" className="btn-ghost shrink-0">
          {MATCHING_LABELS.back}
        </Link>
      </div>

      {/* Current residents in unit */}
      {selectedUnit.placements.length > 0 && (
        <div className="mb-4 tile p-3">
          <p className="text-xs font-semibold text-ui-muted mb-2">
            {MATCHING_LABELS.currentResidents}
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedUnit.placements.map((p) => (
              <Link
                key={p.id}
                href={`/residents/${p.residentId}`}
                className="inline-flex items-center gap-1.5 min-h-[44px] rounded-full bg-ui-surface px-3 text-sm hover:text-action"
              >
                {residentName(p.resident)}
              </Link>
            ))}
          </div>
        </div>
      )}

      {unitMatches.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-ui-muted">{MATCHING_LABELS.noMatchingResidents}</p>
          <Link href="/residents/new" className="btn-outline mt-4 inline-block">
            {MATCHING_LABELS.createNewResident}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {unitMatches.slice(0, DISPLAY_LIMITS.unitMatches).map((match, index) => (
            <div key={match.resident.id} className="tile p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="avatar shrink-0">{residentInitials(match.resident)}</div>
                  <div>
                    <Link
                      href={`/residents/${match.resident.id}`}
                      className="inline-flex items-center py-2 -my-2 font-medium text-ui-text hover:text-action"
                    >
                      {residentName(match.resident)}
                    </Link>
                    <p className="text-sm text-ui-muted">
                      {getLabel(AGE_RANGE_LABELS, match.resident.ageRange)} ·{' '}
                      {(match.resident.languages ?? [])
                        .slice(0, DISPLAY_LIMITS.languagePreview)
                        .map((l: string) => getLabel(LANGUAGE_LABELS, l))
                        .join(', ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {/* An empty flat has nobody to compare with: no figure. */}
                  {match.apartmentFit.totalFactors > 0 ? (
                    <span className="flex flex-col items-end">
                      <span className={`text-lg font-bold ${getScoreColorClass(match.fitScore)}`}>
                        {match.fitScore}%
                      </span>
                      <span className="text-xs text-ui-muted">
                        {knownFactorsLabel(match.apartmentFit)}
                      </span>
                    </span>
                  ) : null}
                  <Link
                    href={`/matching?resident=${match.resident.id}`}
                    className={index === 0 ? 'btn-primary' : 'btn-outline'}
                  >
                    {MATCHING_LABELS.place}
                  </Link>
                </div>
              </div>
              {match.concerns.length > 0 && (
                <div className="mt-2 pt-2 border-t border-ui-border">
                  {match.concerns.map((c: string, i: number) => (
                    <p key={i} className="text-xs text-status-warning-text">
                      <Glyph name="alert" /> {c}
                    </p>
                  ))}
                </div>
              )}
              {match.apartmentFit.strengths.length > 0 && match.concerns.length === 0 && (
                <div className="mt-2 pt-2 border-t border-ui-border">
                  {match.apartmentFit.strengths
                    .slice(0, DISPLAY_LIMITS.matchStrengths)
                    .map((s: string, i: number) => (
                      <p key={i} className="text-xs text-status-success-text">
                        <Glyph name="check" /> {s}
                      </p>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
