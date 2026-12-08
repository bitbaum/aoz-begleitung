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
import {
  FREIZEIT_COST_FILTERS,
  filterFreizeit,
  freizeitTowns,
  isFreizeitCostFilter,
} from '@/lib/activities/freizeit'
import { freizeitCostFilterLabel } from '@/lib/i18n/community-labels'
import { ActivitySuggestForm } from '@/components/portal/ActivitySuggestForm'

export const dynamic = 'force-dynamic'

type Props = {
  searchParams: Promise<{
    category?: string
    cost?: string
    town?: string
    lang?: string
    week?: string
  }>
}

export default async function ActivitiesPage({ searchParams }: Props) {
  const { category, cost, town, lang, week } = await searchParams
  const { t } = await getRequestTranslator()
  const selectedCategory =
    category && (ACTIVITY_CATEGORY_VALUES as readonly string[]).includes(category)
      ? (category as ActivityCategory)
      : undefined
  const now = new Date()

  const published = await listActivities({
    publishedOnly: true,
    category: selectedCategory,
    activeOn: now,
  })
  // S4 Freizeit filters (B13), applied to the published list.
  const towns = freizeitTowns(published)
  const freizeit = {
    cost: isFreizeitCostFilter(cost) ? cost : undefined,
    town: town && towns.includes(town) ? town : undefined,
    language: lang && isCommunityLanguage(lang) ? lang : undefined,
    thisWeek: week === '1',
  }
  const activities = filterFreizeit(published, freizeit, now)
  const filtering = Boolean(
    selectedCategory || freizeit.cost || freizeit.town || freizeit.language || freizeit.thisWeek,
  )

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

      <div className="mb-6 flex flex-wrap gap-2">
        <CategoryLink href="/portal/activities" active={!selectedCategory}>
          {t('activities.allCategories')}
        </CategoryLink>
        {activityCategoryOptions(t, ACTIVITY_CATEGORY_VALUES).map(({ value, label }) => {
          const Icon = ACTIVITY_CATEGORY_ICONS[value]
          return (
            <CategoryLink
              key={value}
              href={`/portal/activities?category=${value}`}
              active={selectedCategory === value}
            >
              <Icon className="h-4 w-4" />
              {label}
            </CategoryLink>
          )
        })}
      </div>

      <form method="get" className="card mb-6 grid gap-3 sm:grid-cols-3">
        {selectedCategory ? <input type="hidden" name="category" value={selectedCategory} /> : null}
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{t('activities.filterCost')}</span>
          <select
            name="cost"
            defaultValue={freizeit.cost ?? ''}
            className="input min-h-[44px] w-full"
          >
            <option value="">{t('activities.filterAny')}</option>
            {FREIZEIT_COST_FILTERS.map((value) => (
              <option key={value} value={value}>
                {freizeitCostFilterLabel(t, value)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{t('activities.filterTown')}</span>
          <select
            name="town"
            defaultValue={freizeit.town ?? ''}
            className="input min-h-[44px] w-full"
          >
            <option value="">{t('activities.filterAny')}</option>
            {towns.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{t('activities.filterLanguage')}</span>
          <select
            name="lang"
            defaultValue={freizeit.language ?? ''}
            className="input min-h-[44px] w-full"
          >
            <option value="">{t('activities.filterAny')}</option>
            {COMMUNITY_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {COMMUNITY_LANGUAGE_ENDONYMS[code]}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="week"
            value="1"
            defaultChecked={freizeit.thisWeek}
            className="h-4 w-4 accent-brand-primary"
          />
          {t('activities.filterThisWeek')}
        </label>
        <div className="flex items-center justify-end sm:col-span-2">
          <button type="submit" className="btn-primary min-h-[44px]">
            {t('activities.filterApply')}
          </button>
        </div>
      </form>

      {activities.length === 0 ? (
        <EmptyState
          title={filtering ? t('empty.filtered') : t('activities.noResults')}
          description={filtering ? t('activities.noResults') : undefined}
          action={
            filtering ? (
              <Link
                href="/portal/activities"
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

function CategoryLink({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className={`min-h-[44px] inline-flex items-center gap-2 rounded-sm px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? 'bg-brand-primary text-ui-on-accent'
          : 'bg-ui-subtle text-ui-muted hover:bg-ui-border'
      }`}
    >
      {children}
    </Link>
  )
}
