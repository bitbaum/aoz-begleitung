import Link from 'next/link'
import { MapPin, Phone, Clock, ExternalLink } from 'lucide-react'
import {
  ACTIVITY_CATEGORY_ICONS,
  ACTIVITY_CATEGORY_VALUES,
  ACTIVITY_COST_BADGES,
  DISCOUNT_CARDS,
  type ActivityCategory,
} from '@/lib/config/activities'
import { listActivities } from '@/lib/data/activities'
import { PageHeader, EmptyState } from '@/components/ui/Page'
import { getRequestTranslator } from '@/lib/i18n/request'
import { activityCategoryOptions, activityCostLabel } from '@/lib/i18n/activity-labels'
import {
  COMMUNITY_LANGUAGES,
  COMMUNITY_LANGUAGE_ENDONYMS,
  isCommunityLanguage,
} from '@/lib/config/directory'
import { FREIZEIT_COST_FILTERS, filterFreizeit, freizeitTowns } from '@/lib/activities/freizeit'
import { freizeitCostFilterLabel } from '@/lib/i18n/community-labels'
import { ActivitySuggestForm } from '@/components/portal/ActivitySuggestForm'
import { FilterBar, filterBarLabels } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'

export const dynamic = 'force-dynamic'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** The towns are the ones actually listed, so the spec is built per request. */
function listSpec(towns: readonly string[]) {
  return urlSpec([
    { key: 'category', options: ACTIVITY_CATEGORY_VALUES },
    { key: 'cost', options: FREIZEIT_COST_FILTERS },
    { key: 'town', options: towns },
    { key: 'lang', options: COMMUNITY_LANGUAGES },
    { key: 'week', kind: 'flag' },
  ])
}

export default async function ActivitiesPage({ searchParams }: Props) {
  const params = await searchParams
  const { t } = await getRequestTranslator()
  // Category narrows the query itself; parse it before the towns are known.
  const selectedCategory = chosen(parseListQuery(params, listSpec([])), 'category') as
    ActivityCategory | undefined
  const now = new Date()

  const published = await listActivities({
    publishedOnly: true,
    category: selectedCategory,
    activeOn: now,
  })
  // S4 Freizeit filters (B13), applied to the published list.
  const towns = freizeitTowns(published)
  const spec = listSpec(towns)
  const listQuery = parseListQuery(params, spec)
  const freizeit = {
    cost: chosen(listQuery, 'cost') as (typeof FREIZEIT_COST_FILTERS)[number] | undefined,
    town: chosen(listQuery, 'town'),
    language: chosen(listQuery, 'lang') as (typeof COMMUNITY_LANGUAGES)[number] | undefined,
    thisWeek: chosen(listQuery, 'week') === '1',
  }
  const activities = filterFreizeit(published, freizeit, now)
  const filtering = Boolean(
    selectedCategory || freizeit.cost || freizeit.town || freizeit.language || freizeit.thisWeek,
  )
  const labels = filterBarLabels(t)
  const filterView = listkitFilterBar({
    path: '/portal/activities',
    params,
    spec,
    query: listQuery,
    facets: [
      {
        key: 'category',
        label: t('listFilter.category'),
        anyLabel: t('activities.allCategories'),
        options: activityCategoryOptions(t, ACTIVITY_CATEGORY_VALUES),
      },
      {
        key: 'cost',
        label: t('activities.filterCost'),
        display: 'select',
        anyLabel: t('activities.filterAny'),
        options: FREIZEIT_COST_FILTERS.map((value) => ({
          value,
          label: freizeitCostFilterLabel(t, value),
        })),
      },
      {
        key: 'town',
        label: t('activities.filterTown'),
        display: 'select',
        anyLabel: t('activities.filterAny'),
        options: towns.map((name) => ({ value: name, label: name })),
      },
      {
        key: 'lang',
        label: t('activities.filterLanguage'),
        display: 'select',
        anyLabel: t('activities.filterAny'),
        options: COMMUNITY_LANGUAGES.map((code) => ({
          value: code,
          label: COMMUNITY_LANGUAGE_ENDONYMS[code],
        })),
      },
      {
        key: 'week',
        label: t('activities.filterThisWeek'),
        display: 'toggle',
        options: [{ value: '1', label: t('activities.filterThisWeek') }],
      },
    ],
  })

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <PageHeader
          title={t('activities.dashboardTitle')}
          description={t('activities.dashboardSubtitle')}
          backHref="/portal"
          backLabel={t('action.back')}
        />
      </div>

      <FilterBar
        className="mb-6"
        labels={labels}
        view={filterView}
        result={`${labels.results}: ${activities.length}`}
      />

      {activities.length === 0 ? (
        <EmptyState
          title={filtering ? t('empty.filtered') : t('activities.noResults')}
          description={filtering ? t('activities.noResults') : undefined}
          action={
            filtering ? (
              <Link
                href={filterView.clearHref ?? '/portal/activities'}
                className="btn-outline min-h-[44px] inline-flex items-center"
              >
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
                    <h2 className="font-semibold text-ui-text">{activity.title}</h2>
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

      <section className="card mt-8" aria-labelledby="suggest-activity">
        <h2 id="suggest-activity" className="font-semibold text-ui-text">
          {t('activities.suggestTitle')}
        </h2>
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
    </div>
  )
}
