import { knownFactorsLabel } from '@/lib/compatibility/aggregate'
import Link from 'next/link'
import type { MatchResult, ResidentWithPlacement } from '@/lib/matching/types'

function spotIdToPlace(match: MatchResult): string {
  return (
    match.bestRoomFit?.spotId || match.unit.spots.find((s) => s.status === 'AVAILABLE')?.id || ''
  )
}
import { EMPTY_STATE_LABELS, MATCH_RESULTS_LABELS, PLACEMENT_PANEL_LABELS } from '@/lib/constants'
import { SubmitButton } from '@/components/ui'
import { placeResident } from '@/lib/actions/matching'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { residentName } from '@/lib/utils/resident-name'
import { MatchCard } from './MatchCard'

interface Props {
  selectedResident: ResidentWithPlacement
  matches: MatchResult[]
  isNewResident: boolean
  fastMode: boolean
  searchQuery?: string
}

export function MatchResultsPanel({
  selectedResident,
  matches,
  isNewResident,
  fastMode,
  searchQuery,
}: Props) {
  const topMatches = matches.slice(0, DISPLAY_LIMITS.dashboardItems)
  const otherMatches = matches.slice(DISPLAY_LIMITS.dashboardItems, DISPLAY_LIMITS.unitMatches)

  const bestQuickMatch = matches.find((m) => {
    const hasBlockingConflicts =
      m.apartmentFit?.conflicts?.some((c) => c.severity === 'BLOCKING') || false
    const hasSpot = !!m.unit.spots?.some((s) => s.status === 'AVAILABLE')
    return !m.hasBlockingIssue && !hasBlockingConflicts && hasSpot
  })

  return (
    <>
      <div className="flex items-center justify-between mb-4 gap-3">
        <h2 className="text-lg font-semibold text-ui-text">
          {MATCH_RESULTS_LABELS.heading(residentName(selectedResident))}
        </h2>
        <div className="flex items-center gap-2">
          <Link
            // `mode=standard` must be explicit: a missing param falls back to
            // the brand default (fast for WG), so an URL without it re-renders
            // Fast Mode and the Standard button appears to do nothing.
            href={`/matching?resident=${selectedResident.id}&mode=standard${isNewResident ? '&new=1' : ''}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''}`}
            className={`btn-outline text-sm min-h-[44px] inline-flex items-center ${!fastMode ? 'bg-ui-subtle' : ''}`}
          >
            {MATCH_RESULTS_LABELS.modeStandard}
          </Link>
          <Link
            href={`/matching?resident=${selectedResident.id}&mode=fast${isNewResident ? '&new=1' : ''}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''}`}
            className={`btn-outline text-sm min-h-[44px] inline-flex items-center ${fastMode ? 'bg-brand-primary/10 text-brand-primary border-brand-primary/40' : ''}`}
          >
            {MATCH_RESULTS_LABELS.modeFast}
          </Link>
          <Link
            href="/matching"
            className="inline-flex items-center min-h-[44px] px-1 text-sm text-ui-muted hover:text-ui-muted"
          >
            {MATCH_RESULTS_LABELS.cancel}
          </Link>
        </div>
      </div>

      {matches.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-ui-muted">{EMPTY_STATE_LABELS.noAvailableUnits}</p>
          <Link href="/housing/new" className="btn-outline mt-4 inline-block">
            {EMPTY_STATE_LABELS.createHousing}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bestQuickMatch && (
            <form
              action={placeResident}
              className="p-3 bg-score-excellent/10 border border-score-excellent/25 rounded-lg"
            >
              <input type="hidden" name="residentId" value={selectedResident.id} />
              <input type="hidden" name="housingUnitId" value={bestQuickMatch.unit.id} />
              <input type="hidden" name="spotId" value={spotIdToPlace(bestQuickMatch)} />
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <p className="text-sm text-status-success-text">
                  {MATCH_RESULTS_LABELS.quickActionDesc(
                    bestQuickMatch.unit.code,
                    bestQuickMatch.apartmentFit.fitScore,
                  )}
                </p>
                <SubmitButton className="btn-primary text-sm min-h-[44px] disabled:opacity-60 disabled:cursor-wait">
                  {MATCH_RESULTS_LABELS.quickActionBtn}
                </SubmitButton>
              </div>
            </form>
          )}

          {fastMode ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ui-muted uppercase tracking-wide">
                  {MATCH_RESULTS_LABELS.fastModeTitle}
                </h3>
                <span className="text-xs text-ui-muted">
                  {MATCH_RESULTS_LABELS.fastModeSubtitle}
                </span>
              </div>
              {matches.slice(0, DISPLAY_LIMITS.topUnits).map((match, idx) => {
                const availableSpotId = spotIdToPlace(match)
                const hasBlockingConflicts =
                  match.apartmentFit?.conflicts?.some((c) => c.severity === 'BLOCKING') || false
                return (
                  <div
                    key={match.unit.id}
                    className={`p-3 rounded-lg border ${idx === 0 ? 'border-score-excellent/30 bg-score-excellent/8' : 'border-ui-border'}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ui-text">
                          #{idx + 1} · {match.unit.code}
                        </p>
                        <p className="text-sm text-ui-muted">{match.unit.address}</p>
                        <p className="text-xs text-ui-muted mt-1">
                          {match.bestRoomFit?.score != null
                            ? `Zimmer ${match.bestRoomFit.spotCode}: ${match.bestRoomFit.score}% mit ${match.bestRoomFit.roommateCount} Mitbewohnenden`
                            : MATCH_RESULTS_LABELS.fitInfo(
                                match.apartmentFit.fitScore,
                                match.unit.placements.length,
                                match.unit.totalBeds,
                              )}
                          {' · '}
                          {knownFactorsLabel(match.apartmentFit)}
                        </p>
                      </div>
                      {availableSpotId && !hasBlockingConflicts ? (
                        <form action={placeResident}>
                          <input type="hidden" name="residentId" value={selectedResident.id} />
                          <input type="hidden" name="housingUnitId" value={match.unit.id} />
                          <input type="hidden" name="spotId" value={availableSpotId} />
                          <SubmitButton className="btn-primary text-sm min-h-[44px] disabled:opacity-60 disabled:cursor-wait">
                            {PLACEMENT_PANEL_LABELS.place}
                          </SubmitButton>
                        </form>
                      ) : (
                        <span className="text-xs text-status-error-text">
                          {PLACEMENT_PANEL_LABELS.blocked}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <>
              {topMatches.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-ui-muted uppercase tracking-wide">
                      {MATCH_RESULTS_LABELS.topMatchesTitle}
                    </h3>
                    <span className="text-xs text-ui-muted">
                      {MATCH_RESULTS_LABELS.topMatchesSubtitle}
                    </span>
                  </div>
                  {topMatches.map((match, idx) => (
                    <MatchCard
                      key={match.unit.id}
                      match={match}
                      resident={selectedResident}
                      rank={idx + 1}
                    />
                  ))}
                </div>
              )}

              {otherMatches.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h3 className="text-sm font-semibold text-ui-muted uppercase tracking-wide">
                    {MATCH_RESULTS_LABELS.otherMatchesTitle}
                  </h3>
                  {otherMatches.map((match) => (
                    <MatchCard key={match.unit.id} match={match} resident={selectedResident} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
