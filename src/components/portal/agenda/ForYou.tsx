import { Sparkles } from 'lucide-react'
import type { MessageKey, Translator } from '@/lib/i18n'
import type { Suggestion } from '@/lib/agenda/suggest'
import { saveInterests } from '@/lib/actions/interests'
import { activityCategoryOptions } from '@/lib/i18n/activity-labels'
import { ACTIVITY_CATEGORY_VALUES } from '@/lib/config/activities'
import { formatZurichDateTime } from '@/lib/utils/local-time'

/**
 * «Für Sie passend, weil …»: up to three offers the rules found for this
 * client, each with its reasons — and the client's own interests, which they
 * can change right here (a plain form; works without JavaScript).
 */
export function ForYou({
  t,
  intlTag,
  suggestions,
  interests,
}: {
  t: Translator
  intlTag: string
  suggestions: readonly Suggestion[]
  interests: readonly string[]
}) {
  const options = activityCategoryOptions(t, ACTIVITY_CATEGORY_VALUES)
  return (
    <section className="card space-y-3" aria-labelledby="for-you">
      <h2 id="for-you" className="flex items-center gap-2 text-lg font-semibold text-ui-text">
        <Sparkles className="h-5 w-5 text-brand-primary" aria-hidden="true" />
        {t('match.title')}
      </h2>
      {suggestions.length === 0 ? (
        <p className="text-sm text-ui-muted">{t('match.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {suggestions.map((suggestion) => (
            <li key={`${suggestion.kind}-${suggestion.id}`} className="text-sm">
              <span className="font-medium text-ui-text">{suggestion.title}</span>
              {suggestion.startsAt ? (
                <span className="numeric text-ui-muted">
                  {' · '}
                  {formatZurichDateTime(suggestion.startsAt, intlTag)}
                </span>
              ) : null}
              <span className="block text-ui-muted">
                {t('match.because')}{' '}
                {suggestion.reasons.map((key) => t(key as MessageKey)).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}

      <details>
        <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-medium text-brand-primary">
          {t('match.interestsTitle')}
        </summary>
        <form action={saveInterests} className="mt-2 space-y-3">
          <p className="text-sm text-ui-muted">{t('match.interestsHint')}</p>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <label
                key={option.value}
                className="chip chip-neutral min-h-[44px] cursor-pointer gap-2 px-3"
              >
                <input
                  type="checkbox"
                  name="interest"
                  value={option.value}
                  defaultChecked={interests.includes(option.value)}
                />
                {option.label}
              </label>
            ))}
          </div>
          <button type="submit" className="btn-outline min-h-[44px] px-4">
            {t('match.interestsSave')}
          </button>
        </form>
      </details>
    </section>
  )
}
