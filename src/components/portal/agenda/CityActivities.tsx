import { MapPin, Phone, Clock, ExternalLink } from 'lucide-react'
import {
  ACTIVITY_CATEGORY_ICONS,
  ACTIVITY_CATEGORY_VALUES,
  ACTIVITY_COST_BADGES,
  DISCOUNT_CARDS,
  type ActivityStatus,
} from '@/lib/config/activities'
import type { listActivities, suggestionsBy } from '@/lib/data/activities'
import type { MessageKey, Translator } from '@/lib/i18n'
import { ACTIVITY_INTEREST_STATUSES } from '@/lib/db/schema-community'
import { setActivityInterest } from '@/lib/actions/activity-interest'
import { activityCategoryOptions, activityCostLabel } from '@/lib/i18n/activity-labels'
import { COMMUNITY_LANGUAGE_ENDONYMS, isCommunityLanguage } from '@/lib/config/directory'
import { ActivitySuggestForm } from '@/components/portal/ActivitySuggestForm'

export type AgendaActivity = Awaited<ReturnType<typeof listActivities>>[number]

const INTEREST_LABEL_KEYS: Record<(typeof ACTIVITY_INTEREST_STATUSES)[number], MessageKey> = {
  GOING: 'events.rsvpGoing',
  INTERESTED: 'agenda.interested',
}

/**
 * One activity in Zürich, in the agenda: what, where, when, cost — and the
 * reader's «Ich komme» / «Interesse», with how many are coming (a count:
 * these are people from every house, not my flatmates). Was part of
 * `/portal/activities` until events and activities became one agenda.
 */
export function ActivityCard({
  activity,
  mine,
  going,
  recommendedBy,
  t,
}: {
  activity: AgendaActivity
  mine: 'GOING' | 'INTERESTED' | undefined
  going: number
  /** Set when someone on my team recommended it; null = recommended, name unknown. */
  recommendedBy?: string | null
  t: Translator
}) {
  const Icon = ACTIVITY_CATEGORY_ICONS[activity.category]
  return (
    <article className="card">
      {recommendedBy !== undefined ? (
        <p className="chip chip-success mb-2 inline-flex">
          {recommendedBy
            ? `${t('agenda.recommendedBy')} ${recommendedBy}`
            : t('agenda.recommended')}
        </p>
      ) : null}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Icon className="h-5 w-5 text-action" />
          <h3 className="font-semibold text-ui-text">{activity.title}</h3>
        </div>
        <span className={`badge ${ACTIVITY_COST_BADGES[activity.cost]}`}>
          {activityCostLabel(t, activity.cost)}
        </span>
      </div>

      <p className="written text-sm text-ui-muted mt-2">{activity.description}</p>

      {activity.costNote ? (
        <p className="text-xs text-ui-muted mt-1 italic">{activity.costNote}</p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ui-muted">
        {activity.location ? (
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" /> {activity.location}
          </span>
        ) : null}
        {activity.schedule ? (
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" /> {activity.schedule}
          </span>
        ) : null}
        {activity.town ? <span>{activity.town}</span> : null}
        {activity.languages?.length ? (
          <span>
            {activity.languages
              .map((code) => (isCommunityLanguage(code) ? COMMUNITY_LANGUAGE_ENDONYMS[code] : code))
              .join(' · ')}
          </span>
        ) : null}
        {activity.discountCards?.length ? (
          <span>
            {t('activities.discountCardsAccepted')}{' '}
            {activity.discountCards
              .map((id) => DISCOUNT_CARDS.find((card) => card.id === id)?.name ?? id)
              .join(', ')}
          </span>
        ) : null}
      </div>

      {activity.website || activity.phone ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {activity.website ? (
            <a
              href={activity.website}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline text-sm inline-flex items-center gap-2"
            >
              <ExternalLink className="h-4 w-4" />
              {t('activities.website')}
            </a>
          ) : null}
          {activity.phone ? (
            <a
              href={`tel:${activity.phone.replace(/\s/g, '')}`}
              className="btn btn-outline text-sm inline-flex items-center gap-2"
            >
              <Phone className="h-4 w-4" />
              {activity.phone}
            </a>
          ) : null}
        </div>
      ) : null}
      {/* «Ich komme» / «Interesse»: pressing your own answer again takes it back. */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {ACTIVITY_INTEREST_STATUSES.map((status) => (
          <form key={status} action={setActivityInterest}>
            <input type="hidden" name="activityId" value={activity.id} />
            <input type="hidden" name="status" value={status} />
            <button
              type="submit"
              aria-pressed={mine === status}
              className={
                mine === status ? 'btn-primary min-h-[44px] px-4' : 'btn-outline min-h-[44px] px-4'
              }
            >
              {t(INTEREST_LABEL_KEYS[status])}
            </button>
          </form>
        ))}
        {going > 0 ? (
          <span className="text-sm text-ui-muted">
            {t('agenda.goingCount')}: <span className="numeric">{going}</span>
          </span>
        ) : null}
      </div>
    </article>
  )
}

/** The same three words as for a place somebody found. */
const SUGGESTION_STATUS_KEYS: Record<ActivityStatus, MessageKey> = {
  DRAFT: 'board.findInReview',
  PUBLISHED: 'board.findPublished',
  ARCHIVED: 'board.findArchived',
}

/** «Aktivität vorschlagen»: a resident suggests one; it lands as a draft for staff. */
export function ActivitySuggest({
  suggestions,
  t,
}: {
  suggestions: Awaited<ReturnType<typeof suggestionsBy>>
  t: Translator
}) {
  return (
    <section className="card" aria-labelledby="suggest-activity">
      <h3 id="suggest-activity" className="font-semibold text-ui-text">
        {t('activities.suggestTitle')}
      </h3>
      <p className="mt-1 text-sm text-ui-muted">{t('activities.suggestIntro')}</p>
      {suggestions.length > 0 ? (
        <ul className="mt-3 divide-y divide-ui-border">
          {suggestions.map((suggestion) => (
            <li
              key={suggestion.id}
              className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm"
            >
              <span className="text-ui-text">{suggestion.title}</span>
              <span className="text-ui-muted">{t(SUGGESTION_STATUS_KEYS[suggestion.status])}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <ActivitySuggestForm
        categories={activityCategoryOptions(t, ACTIVITY_CATEGORY_VALUES)}
        costs={(['FREE', 'UNDER_10', 'DISCOUNT_CARD', 'PAID'] as const).map((value) => ({
          value,
          label: activityCostLabel(t, value),
        }))}
        labels={{
          title: t('activities.suggestName'),
          description: t('activities.suggestDescription'),
          category: t('activities.suggestCategory'),
          cost: t('activities.suggestCost'),
          town: t('activities.filterTown'),
          schedule: t('activities.suggestWhen'),
          website: t('activities.suggestLink'),
          submit: t('activities.suggestSubmit'),
          sent: t('activities.suggestSent'),
          invalid: t('activities.suggestInvalid'),
          failed: t('activities.suggestFailed'),
        }}
      />
    </section>
  )
}
