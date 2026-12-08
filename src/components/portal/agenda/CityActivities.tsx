import Link from 'next/link'
import { MapPin, Phone, Clock, ExternalLink } from 'lucide-react'
import {
  ACTIVITY_CATEGORY_ICONS,
  ACTIVITY_CATEGORY_VALUES,
  ACTIVITY_COST_BADGES,
  DISCOUNT_CARDS,
} from '@/lib/config/activities'
import type { listActivities } from '@/lib/data/activities'
import { EmptyState } from '@/components/ui/Page'
import type { Translator } from '@/lib/i18n'
import { activityCategoryOptions, activityCostLabel } from '@/lib/i18n/activity-labels'
import { COMMUNITY_LANGUAGE_ENDONYMS, isCommunityLanguage } from '@/lib/config/directory'
import { ActivitySuggestForm } from '@/components/portal/ActivitySuggestForm'

export type AgendaActivity = Awaited<ReturnType<typeof listActivities>>[number]

/**
 * «In Zürich»: published activities, already filtered by the agenda's one
 * FilterBar, and the form to suggest one. Was the body of
 * `/portal/activities` until events and activities became one agenda.
 */
export function CityActivities({
  t,
  activities,
  filtering,
  clearHref,
}: {
  t: Translator
  activities: readonly AgendaActivity[]
  filtering: boolean
  clearHref: string
}) {
  return (
    <>
      {activities.length === 0 ? (
        <EmptyState
          title={filtering ? t('empty.filtered') : t('activities.noResults')}
          description={filtering ? t('activities.noResults') : undefined}
          action={
            filtering ? (
              <Link href={clearHref} className="btn-outline min-h-[44px] inline-flex items-center">
                {t('empty.clearFilters')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {activities.map((activity) => {
            const Icon = ACTIVITY_CATEGORY_ICONS[activity.category]
            return (
              <article key={activity.id} className="card">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Icon className="h-5 w-5 text-brand-primary" />
                    <h3 className="font-semibold text-ui-text">{activity.title}</h3>
                  </div>
                  <span className={`badge ${ACTIVITY_COST_BADGES[activity.cost]}`}>
                    {activityCostLabel(t, activity.cost)}
                  </span>
                </div>

                <p className="text-sm text-ui-muted mt-2">{activity.description}</p>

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
                        .map((code) =>
                          isCommunityLanguage(code) ? COMMUNITY_LANGUAGE_ENDONYMS[code] : code,
                        )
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
              </article>
            )
          })}
        </div>
      )}

      <section className="card" aria-labelledby="suggest-activity">
        <h3 id="suggest-activity" className="font-semibold text-ui-text">
          {t('activities.suggestTitle')}
        </h3>
        <p className="mt-1 text-sm text-ui-muted">{t('activities.suggestIntro')}</p>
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
    </>
  )
}
