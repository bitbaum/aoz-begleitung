import { knownFactorsLabel } from '@/lib/compatibility/aggregate'
import Link from '@/components/ui/Link'
import type { MatchResult, ResidentWithPlacement } from '@/lib/matching/types'

import { EMPTY_STATE_LABELS, MATCH_RESULTS_LABELS, PLACEMENT_PANEL_LABELS } from '@/lib/constants'
import { SubmitButton } from '@/components/ui'
import { TabLink, TabLinkGroup } from '@/components/ui/Tabs'
import { placeResident } from '@/lib/actions/matching'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { residentName } from '@/lib/utils/resident-name'
import { MatchCard } from './MatchCard'

function spotIdToPlace(match: MatchResult): string {
  return (
    match.bestRoomFit?.spotId || match.unit.spots.find((s) => s.status === 'AVAILABLE')?.id || ''
  )
}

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

  const modeHref = (mode: 'standard' | 'fast') =>
    `/matching?resident=${selectedResident.id}&mode=${mode}${isNewResident ? '&new=1' : ''}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''}`

  return (
    <>
      <div className="mb-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 pt-2.5 text-lg font-semibold leading-snug text-ui-text">
            {MATCH_RESULTS_LABELS.heading(residentName(selectedResident))}
          </h2>
          <Link href="/matching" className="btn-ghost shrink-0">
            {MATCH_RESULTS_LABELS.cancel}
          </Link>
        </div>
        {/* `mode` is always explicit: a missing param falls back to the brand
            default (fast for WG), so «Ausführlich» would appear to do nothing. */}
        <TabLinkGroup label={MATCH_RESULTS_LABELS.modeLabel}>
          <TabLink
            href={modeHref('standard')}
            label={MATCH_RESULTS_LABELS.modeStandard}
            active={!fastMode}
          />
          <TabLink
            href={modeHref('fast')}
            label={MATCH_RESULTS_LABELS.modeFast}
            active={fastMode}
          />
        </TabLinkGroup>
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
          {fastMode ? (
            <div className="space-y-3">
              <div className="tile divide-y divide-ui-border">
                {matches.slice(0, DISPLAY_LIMITS.topUnits).map((match, idx) => {
                  const availableSpotId = spotIdToPlace(match)
                  const hasBlockingConflicts =
                    match.apartmentFit?.conflicts?.some((c) => c.severity === 'BLOCKING') || false
                  return (
                    <div key={match.unit.id} className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 basis-52">
                          <p className="font-medium text-ui-text">{match.unit.code}</p>
                          <p className="text-sm text-ui-muted">{match.unit.address}</p>
                          <p className="text-xs text-ui-muted mt-1">
                            {match.bestRoomFit?.score != null
                              ? `Zimmer ${match.bestRoomFit.spotCode}: ${match.bestRoomFit.score}% mit ${match.bestRoomFit.roommateCount} Mitbewohnenden`
                              : match.unit.placements.length === 0
                                ? MATCH_RESULTS_LABELS.emptyUnit(match.unit.totalBeds)
                                : MATCH_RESULTS_LABELS.fitInfo(
                                    match.apartmentFit.fitScore,
                                    match.unit.placements.length,
                                    match.unit.totalBeds,
                                  )}
                            {match.apartmentFit.totalFactors > 0
                              ? ` · ${knownFactorsLabel(match.apartmentFit)}`
                              : null}
                          </p>
                        </div>
                        {availableSpotId && !hasBlockingConflicts ? (
                          <form action={placeResident}>
                            <input type="hidden" name="residentId" value={selectedResident.id} />
                            <input type="hidden" name="housingUnitId" value={match.unit.id} />
                            <input type="hidden" name="spotId" value={availableSpotId} />
                            <SubmitButton
                              className={`${idx === 0 ? 'btn-primary' : 'btn-outline'} text-sm min-h-[44px] disabled:opacity-60 disabled:cursor-wait`}
                            >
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
            </div>
          ) : (
            <>
              {topMatches.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-ui-muted ">
                      {MATCH_RESULTS_LABELS.topMatchesTitle}
                    </h3>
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
                  <h3 className="text-sm font-semibold text-ui-muted ">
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
