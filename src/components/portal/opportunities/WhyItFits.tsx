import type { Translator } from '@/lib/i18n'
import { taskMixTaskLabel } from '@/lib/i18n/opportunity-labels'
import type { Fit } from '@/lib/match/jobs'

/** Why a place suits the reader: their own wishes, said back to them. */
export function WhyItFits({ fit, t }: { fit: Fit; t: Translator }) {
  const reasons = [
    ...(fit.role ? [fit.role] : []),
    ...fit.tasks.map((task) => taskMixTaskLabel(t, task)),
    ...(fit.germanEnough ? [t('board.fitsGerman')] : []),
    ...(fit.hoursFit ? [t('board.fitsHours')] : []),
  ]
  return (
    <div className="mt-3 tile p-3 text-sm">
      <p className="text-ui-text">
        <span className="font-medium">{t('board.fitsBecause')}</span> {reasons.join(' · ')}
      </p>
      {fit.germanMissing ? (
        <p className="mt-1 text-status-warning-text">
          {t('board.fitsGermanMissing')} {fit.germanMissing.needs}
        </p>
      ) : null}
    </div>
  )
}
