import { Glyph } from '@/components/ui/Glyph'
import Link from '@/components/ui/Link'
import { AGE_RANGE_LABELS, LANGUAGE_LABELS, WHO_FITS_HERE_LABELS, getLabel } from '@/lib/constants'
import { getScoreColorClass } from '@/lib/utils'
import { getScoreLevel, DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { residentInitials, residentName, type NamedResident } from '@/lib/utils/resident-name'

interface CompatibleResident {
  resident: NamedResident & {
    id: string
    ageRange: string | null
    languages: string[]
  }
  fitScore: number
  strengths: string[]
  concerns: string[]
}

interface Props {
  unitId: string
  availableSpaces: number
  compatibleResidents: CompatibleResident[]
}

export function WhoFitsHereCard({ unitId, availableSpaces, compatibleResidents }: Props) {
  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-ui-text">{WHO_FITS_HERE_LABELS.heading}</h2>
          <p className="text-sm text-ui-muted">
            {availableSpaces}{' '}
            {availableSpaces === 1
              ? WHO_FITS_HERE_LABELS.spaceCountSingular
              : WHO_FITS_HERE_LABELS.spaceCountPlural}
          </p>
        </div>
        <Link href={`/matching?unit=${unitId}`} className="btn-outline text-sm">
          {WHO_FITS_HERE_LABELS.showAll}
        </Link>
      </div>

      {compatibleResidents.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-ui-muted mb-3">{WHO_FITS_HERE_LABELS.emptyState}</p>
          <Link href="/residents/new" className="btn-primary text-sm">
            {WHO_FITS_HERE_LABELS.addResident}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {compatibleResidents.map((match) => {
            const scoreLevel = getScoreLevel(match.fitScore)
            const isGoodFit = scoreLevel === 'excellent' || scoreLevel === 'good'
            return (
              <div
                key={match.resident.id}
                className={`flex items-center justify-between p-3 rounded-lg border ${
                  match.concerns.length > 0
                    ? 'border-status-warning/25 bg-status-warning/10'
                    : isGoodFit
                      ? 'border-status-success/25 bg-status-success/10'
                      : 'border-ui-border bg-ui-subtle'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="avatar">{residentInitials(match.resident)}</div>
                  <div>
                    <Link
                      href={`/residents/${match.resident.id}`}
                      className="inline-flex items-center py-2 -my-2 font-medium text-ui-text hover:text-action"
                    >
                      {residentName(match.resident)}
                    </Link>
                    <p className="text-sm text-ui-muted">
                      {getLabel(AGE_RANGE_LABELS, match.resident.ageRange)} ·{' '}
                      {match.resident.languages
                        ?.slice(0, DISPLAY_LIMITS.languagePreview)
                        .map((l: string) => getLabel(LANGUAGE_LABELS, l))
                        .join(', ')}
                    </p>
                    {match.strengths.length > 0 && match.concerns.length === 0 && (
                      <p className="text-xs text-status-success-text mt-0.5">
                        <Glyph name="check" /> {match.strengths[0]}
                      </p>
                    )}
                    {match.concerns.length > 0 && (
                      <p className="text-xs text-status-warning-text mt-0.5">{match.concerns[0]}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-lg font-bold ${getScoreColorClass(match.fitScore)}`}>
                    {match.fitScore}%
                  </span>
                  <Link
                    href={`/matching?resident=${match.resident.id}`}
                    className="btn-primary text-sm"
                  >
                    {WHO_FITS_HERE_LABELS.place}
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
