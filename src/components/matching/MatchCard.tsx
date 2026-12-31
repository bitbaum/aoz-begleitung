import { Glyph } from '@/components/ui/Glyph'
import Link from '@/components/ui/Link'
import { ChevronDown } from 'lucide-react'
import type { Resident } from '@/lib/db'
import type { ApartmentConflict } from '@/lib/compatibility/types'
import type { MatchResult, CompatibilityDetail } from '@/lib/matching/types'
import { placeResident } from '@/lib/actions/matching'
import { MATCHING_LABELS, RANKING_LABELS } from '@/lib/constants'
import { describeRankingFactor, isHelpingFactor } from '@/lib/matching/describe-ranking'
import { isBlockingConcern } from '@/lib/compatibility/unit-concerns'
import { getScoreColorClass } from '@/lib/utils'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { SpotSelection } from './SpotSelection'
import { ApartmentProfileSection } from './ApartmentProfileSection'
import { residentName } from '@/lib/utils/resident-name'

interface Props {
  match: MatchResult
  resident: Resident
  rank?: number
}

export function MatchCard({ match, resident, rank }: Props) {
  const occupancy = match.unit.placements.length
  const realSuccessData = match.realSuccessData

  const allStrengths: string[] = []
  const allConcerns: string[] = []

  match.compatibilityDetails.forEach((detail: CompatibilityDetail) => {
    detail.score.strengths?.forEach((s: string) => {
      if (!allStrengths.includes(s)) allStrengths.push(s)
    })
    detail.score.concerns?.forEach((c: string) => {
      if (!allConcerns.includes(c)) allConcerns.push(c)
    })
  })

  const roommateLanguages = match.unit.placements.flatMap((p) => p.resident.languages || [])
  const sharedLanguages = (resident.languages || []).filter((l: string) =>
    roommateLanguages.includes(l),
  )

  // The order of this list is a decision the product makes on someone's
  // behalf, so it has to be readable. `rankingFactors` is already sorted by
  // strength, and splitting it preserves that within each side.
  const rankingHelps = match.rankingFactors.filter(isHelpingFactor)
  const rankingHurts = match.rankingFactors.filter((factor) => !isHelpingFactor(factor))

  // `match.hasBlockingIssue` is what the ranking penalises by 1000, so reading
  // it here is what keeps the chip on the card and the sort order describing the same
  // unit. The card used to re-derive this by substring-matching German prose
  // ("Rollstuhl", "Erdgeschoss"), which meant rewording a label in
  // PLACEMENT_CONCERN_LABELS — the one place such a reword would happen —
  // silently stopped marking blocked units while still burying them.
  const hasBlockingIssues = match.hasBlockingIssue

  return (
    <article className="tile p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          {rank === 1 && !hasBlockingIssues ? (
            <span className="chip chip-success mb-1">{MATCHING_LABELS.topRecommendation}</span>
          ) : hasBlockingIssues ? (
            <span className="badge badge-alert mb-1">{MATCHING_LABELS.blocked}</span>
          ) : null}
          <h4>
            <Link
              href={`/housing/${match.unit.id}`}
              className="tap-target font-semibold text-ui-text hover:text-action"
            >
              {match.unit.code}
            </Link>
          </h4>
          <p className="text-sm text-ui-muted">{match.unit.address}</p>
        </div>
        <div className="shrink-0 text-right text-sm">
          <p className="tabular-nums text-ui-text">
            {occupancy === 0
              ? MATCHING_LABELS.empty
              : `${occupancy}/${match.unit.totalBeds} belegt`}
          </p>
          {match.bestRoomFit?.score != null ? (
            <p className="tabular-nums text-ui-muted">
              Zimmer {match.bestRoomFit.spotCode}: {match.bestRoomFit.score}%
            </p>
          ) : null}
        </div>
      </div>

      {(allStrengths.length > 0 || sharedLanguages.length > 0 || occupancy === 0) && (
        <div className="mb-3 space-y-1">
          {occupancy === 0 && (
            <p className="text-xs text-status-success-text">
              <Glyph name="check" /> {MATCHING_LABELS.noRoommatesNoConflicts}
            </p>
          )}
          {sharedLanguages.length > 0 && (
            <p className="text-xs text-status-success-text">
              <Glyph name="check" /> {MATCHING_LABELS.sharedLanguageWith}{' '}
              {
                match.unit.placements.filter((p) =>
                  (resident.languages || []).some((l: string) =>
                    (p.resident.languages || []).includes(l),
                  ),
                ).length
              }{' '}
              {MATCHING_LABELS.residentsCount}
            </p>
          )}
          {allStrengths.slice(0, DISPLAY_LIMITS.matchStrengths).map((strength, i) => (
            <p key={i} className="text-xs text-status-success-text">
              <Glyph name="check" /> {strength}
            </p>
          ))}
        </div>
      )}

      {match.unitConcerns.length > 0 && (
        <div className="mb-3">
          {match.unitConcerns.map((concern: string, i: number) => (
            <p
              key={i}
              className={`text-xs ${
                isBlockingConcern(concern)
                  ? 'text-status-error-text font-medium'
                  : 'text-status-warning-text'
              }`}
            >
              <Glyph name="alert" /> {concern}
            </p>
          ))}
        </div>
      )}

      {allConcerns.length > 0 && (
        <div className="mb-3">
          {allConcerns.slice(0, DISPLAY_LIMITS.matchConcerns).map((concern, i) => (
            <p key={i} className="text-xs text-status-warning-text">
              <Glyph name="alert" /> {concern}
            </p>
          ))}
          {allConcerns.length > DISPLAY_LIMITS.matchConcerns && (
            <p className="text-xs text-ui-muted">
              {MATCHING_LABELS.moreConcerns(allConcerns.length - DISPLAY_LIMITS.matchConcerns)}
            </p>
          )}
        </div>
      )}

      {match.safeguardWarnings.length > 0 && (
        <div className="mb-3 p-3 bg-status-warning/10 border border-status-warning/30 rounded-lg">
          <p className="text-xs font-semibold text-status-warning-text mb-1">
            Hinweis zur Bewertung
          </p>
          {match.safeguardWarnings.map((warning, i) => (
            <p key={i} className="text-xs text-status-warning-text">
              {warning.message}
            </p>
          ))}
        </div>
      )}

      <details className="group mb-3">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-sm font-medium text-action [&::-webkit-details-marker]:hidden">
          {MATCHING_LABELS.details}
          <ChevronDown
            className="h-4 w-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        {match.unit.placements.length > 0 && (
          <div className="mb-3">
            <p className="text-xs text-ui-muted mb-1">{MATCHING_LABELS.currentResidents}</p>
            <div className="space-y-1">
              {match.unit.placements.map((p) => {
                const detail = match.compatibilityDetails.find(
                  (d: CompatibilityDetail) => d.resident.id === p.resident.id,
                )
                const hasSharedLang = (resident.languages || []).some((l: string) =>
                  (p.resident.languages || []).includes(l),
                )
                const concernCount = detail?.score.concerns?.length || 0
                return (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <span className="font-medium">{residentName(p.resident)}</span>
                    <span
                      className={
                        concernCount > 0 ? 'text-status-warning-text' : 'text-status-success-text'
                      }
                    >
                      {hasSharedLang ? 'Gemeinsame Sprache' : 'Keine gemeinsame Sprache'}
                      {concernCount > 0 && ` · ${concernCount} ${MATCHING_LABELS.concerns}`}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {match.unitMetrics && (
          <div className="mb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-ui-muted">
                  {MATCHING_LABELS.history} {match.unitMetrics.label}
                </span>
                {match.unitMetrics.incidentFreeMonths > 0 && (
                  <span className="text-xs text-status-success-text">
                    {`(${match.unitMetrics.incidentFreeMonths} Mt. konfliktfrei)`}
                  </span>
                )}
              </div>
              <span className="text-xs text-ui-muted">
                {match.unitMetrics.conflictRate.toFixed(1)}/Monat Ø
              </span>
            </div>
            {match.unitMetrics.riskLevel === 'HIGH' ||
            match.unitMetrics.riskLevel === 'CRITICAL' ? (
              <p className="text-xs text-status-warning-text mt-1">
                <Glyph name="alert" /> {match.unitMetrics.recentConflicts} Konflikte letzte 30 Tage
              </p>
            ) : null}
          </div>
        )}

        {match.apartmentProfile && (
          <ApartmentProfileSection
            apartmentProfile={match.apartmentProfile}
            apartmentFit={match.apartmentFit}
            placements={match.unit.placements}
            newResident={resident}
          />
        )}

        {match.apartmentFit && !match.apartmentProfile.isEmpty && (
          <div className="mb-3">
            {realSuccessData && realSuccessData.totalPlacements > 0 ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-action">
                    <Glyph name="chart" /> {MATCHING_LABELS.historicalData} (
                    {realSuccessData.totalPlacements} {MATCHING_LABELS.placements}):
                  </span>
                  <span
                    className={`text-xs font-bold ${getScoreColorClass(realSuccessData.successRate)}`}
                  >
                    {realSuccessData.successRate}% {MATCHING_LABELS.successRate}
                  </span>
                </div>
                <p className="text-xs text-action/80 mt-1">
                  {realSuccessData.successfulPlacements}/{realSuccessData.totalPlacements}{' '}
                  {MATCHING_LABELS.placementsWithSimilar} ({match.apartmentFit.fitScore}%{' '}
                  {MATCHING_LABELS.plusMinusTen}){' '}
                  {MATCHING_LABELS.successRateDesc(realSuccessData.successRate)}
                </p>
              </>
            ) : (
              <div className="text-xs text-action/80">
                <Glyph name="chart" /> {MATCHING_LABELS.noHistoricalData} (
                {match.apartmentFit.fitScore}% {MATCHING_LABELS.plusMinusTen}){' '}
                {MATCHING_LABELS.available}.
              </div>
            )}
          </div>
        )}

        {rankingHelps.length + rankingHurts.length > 0 && (
          <details className="mb-3 border-t border-ui-border pt-2">
            <summary className="min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center text-xs font-medium text-action">
              {RANKING_LABELS.why}
            </summary>
            <p className="mt-1 text-2xs text-ui-muted">{RANKING_LABELS.hint}</p>
            <div className="mt-2 space-y-1">
              {rankingHelps.map((factor) => (
                <p key={factor.id} className="text-xs text-status-success-text">
                  {RANKING_LABELS.helps}: {describeRankingFactor(factor)}
                </p>
              ))}
              {rankingHurts.map((factor) => (
                <p key={factor.id} className="text-xs text-status-warning-text">
                  {RANKING_LABELS.hurts}: {describeRankingFactor(factor)}
                </p>
              ))}
            </div>
          </details>
        )}
      </details>

      {match.unit.spots && match.unit.spots.length > 0 && (
        <SpotSelection
          spots={match.unit.spots}
          resident={resident}
          match={match}
          primary={rank === 1}
        />
      )}

      {(!match.unit.spots || match.unit.spots.length === 0) &&
        (() => {
          const hasBlockingConflicts =
            match.apartmentFit?.conflicts.some(
              (c: ApartmentConflict) => c.severity === 'BLOCKING',
            ) || false
          const fitScore = match.apartmentFit?.fitScore || 100

          return (
            <form action={placeResident}>
              <input type="hidden" name="residentId" value={resident.id} />
              <input type="hidden" name="housingUnitId" value={match.unit.id} />
              <input type="hidden" name="apartmentFitScore" value={fitScore} />
              <input
                type="hidden"
                name="hasBlockingConflicts"
                value={String(hasBlockingConflicts)}
              />
              <button
                type="submit"
                className={`btn-primary w-full ${hasBlockingConflicts ? 'opacity-50 cursor-not-allowed bg-ui-muted' : ''}`}
                disabled={hasBlockingConflicts}
              >
                {hasBlockingConflicts
                  ? MATCHING_LABELS.blocked
                  : fitScore < 50
                    ? MATCHING_LABELS.placeLowCompat
                    : MATCHING_LABELS.place}
              </button>
            </form>
          )
        })()}
    </article>
  )
}
