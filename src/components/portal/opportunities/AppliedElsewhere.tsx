import { DateInput } from '@/components/ui/DateInput'
import { logExternalApplication } from '@/lib/actions/board'
import type { externalApplicationsFor } from '@/lib/data/board'
import type { Translator } from '@/lib/i18n'
import { formatDate } from '@/lib/utils/formatting'

/**
 * Applications made anywhere: the coach's record stays complete without the
 * coach typing it. Everyone may, whatever their support level.
 */
export function AppliedElsewhere({
  external,
  t,
  intlTag,
}: {
  external: Awaited<ReturnType<typeof externalApplicationsFor>>
  t: Translator
  intlTag: string
}) {
  return (
    <section id="applied-elsewhere" className="mb-8">
      <h2 className="text-lg font-semibold text-ui-text mb-1">{t('board.elsewhereTitle')}</h2>
      <p className="text-sm text-ui-muted mb-3">{t('board.elsewhereHint')}</p>
      <form action={logExternalApplication} className="card grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="block text-sm text-ui-text">{t('board.elsewhereEmployer')}</span>
          <input name="employer" required maxLength={200} className="input min-h-[44px]" />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm text-ui-text">{t('board.elsewherePosition')}</span>
          <input name="position" maxLength={200} className="input min-h-[44px]" />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-sm text-ui-text">{t('board.elsewhereDate')}</span>
          <DateInput name="appliedOn" required locale={intlTag} className="input min-h-[44px]" />
        </label>
        <div className="sm:col-span-3">
          <button type="submit" className="btn-outline">
            {t('board.elsewhereSubmit')}
          </button>
        </div>
      </form>
      {external.length > 0 ? (
        <div className="mt-3">
          <p className="eyebrow">{t('board.elsewhereList')}</p>
          <ul className="mt-1 space-y-1 text-sm text-ui-text">
            {external.map((entry) => (
              <li key={entry.id}>
                {formatDate(new Date(`${entry.appliedOn}T12:00:00Z`), intlTag)}
                {' · '}
                {entry.employer}
                {entry.position ? ` · ${entry.position}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
