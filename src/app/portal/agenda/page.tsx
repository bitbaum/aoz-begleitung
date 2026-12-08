import type { Metadata } from 'next'
import { ACTIVITY_CATEGORY_VALUES, type ActivityCategory } from '@/lib/config/activities'
import { listActivities } from '@/lib/data/activities'
import { PageHeader, PageShell, SectionHeader } from '@/components/ui/Page'
import { getRequestTranslator } from '@/lib/i18n/request'
import { requireResidentCookie } from '@/lib/portal-auth'
import { activityCategoryOptions } from '@/lib/i18n/activity-labels'
import { COMMUNITY_LANGUAGES, COMMUNITY_LANGUAGE_ENDONYMS } from '@/lib/config/directory'
import { FREIZEIT_COST_FILTERS, filterFreizeit, freizeitTowns } from '@/lib/activities/freizeit'
import { freizeitCostFilterLabel } from '@/lib/i18n/community-labels'
import { FilterBar, filterBarLabels } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { AGENDA_PATH, AGENDA_WHERE, type AgendaWhere } from '@/lib/config/agenda'
import { HouseEvents } from '@/components/portal/agenda/HouseEvents'
import { CityActivities } from '@/components/portal/agenda/CityActivities'
import { PortalWhoHelps } from '@/components/portal/PortalWhoHelps'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.agenda') }
}
export const dynamic = 'force-dynamic'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** The towns are the ones actually listed, so the spec is built per request. */
function listSpec(towns: readonly string[]) {
  return urlSpec([
    { key: 'where', options: AGENDA_WHERE },
    { key: 'category', options: ACTIVITY_CATEGORY_VALUES },
    { key: 'cost', options: FREIZEIT_COST_FILTERS },
    { key: 'town', options: towns },
    { key: 'lang', options: COMMUNITY_LANGUAGES },
    { key: 'week', kind: 'flag' },
  ])
}

/**
 * One agenda for free time: what happens in my house (house events) and in
 * Zürich (published activities). They were two pages, «Veranstaltungen» and
 * «Aktivitäten», that a resident had to know apart; their old addresses now
 * redirect here with the matching `where` facet.
 *
 * Activities are shared reference data, the same in both worlds; house events
 * are read for the reader's own flat only.
 */
export default async function PortalAgendaPage({ searchParams }: Props) {
  await requireResidentCookie('/login')
  const params = await searchParams
  const { t } = await getRequestTranslator()

  // `where` and the category narrow the query; parse them before towns are known.
  const early = parseListQuery(params, listSpec([]))
  const where = chosen(early, 'where') as AgendaWhere | undefined
  const showHouse = where !== 'city'
  const showCity = where !== 'house'
  const selectedCategory = chosen(early, 'category') as ActivityCategory | undefined
  const now = new Date()

  const published = showCity
    ? await listActivities({ publishedOnly: true, category: selectedCategory, activeOn: now })
    : []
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
    path: AGENDA_PATH,
    params,
    spec,
    query: listQuery,
    facets: [
      {
        key: 'where',
        label: t('agenda.where'),
        anyLabel: t('agenda.whereAll'),
        options: [
          { value: 'house', label: t('agenda.whereHouse') },
          { value: 'city', label: t('agenda.whereCity') },
        ],
      },
      // The activity filters only mean something where activities are shown.
      ...(showCity
        ? [
            {
              key: 'category',
              label: t('listFilter.category'),
              anyLabel: t('activities.allCategories'),
              options: activityCategoryOptions(t, ACTIVITY_CATEGORY_VALUES),
            },
            {
              key: 'cost',
              label: t('activities.filterCost'),
              display: 'select' as const,
              anyLabel: t('activities.filterAny'),
              options: FREIZEIT_COST_FILTERS.map((value) => ({
                value,
                label: freizeitCostFilterLabel(t, value),
              })),
            },
            {
              key: 'town',
              label: t('activities.filterTown'),
              display: 'select' as const,
              anyLabel: t('activities.filterAny'),
              options: towns.map((name) => ({ value: name, label: name })),
            },
            {
              key: 'lang',
              label: t('activities.filterLanguage'),
              display: 'select' as const,
              anyLabel: t('activities.filterAny'),
              options: COMMUNITY_LANGUAGES.map((code) => ({
                value: code,
                label: COMMUNITY_LANGUAGE_ENDONYMS[code],
              })),
            },
            {
              key: 'week',
              label: t('activities.filterThisWeek'),
              display: 'toggle' as const,
              options: [{ value: '1', label: t('activities.filterThisWeek') }],
            },
          ]
        : []),
    ],
  })

  return (
    <PageShell>
      <PageHeader title={t('agenda.title')} description={t('agenda.subtitle')} />

      <FilterBar
        labels={labels}
        view={filterView}
        result={showCity ? `${labels.results}: ${activities.length}` : undefined}
      />

      {showHouse ? (
        <section className="space-y-4" aria-label={t('agenda.whereHouse')}>
          {where ? null : <SectionHeader title={t('agenda.whereHouse')} />}
          <HouseEvents />
        </section>
      ) : null}

      {showCity ? (
        <section className="space-y-4" aria-label={t('agenda.whereCity')}>
          {where ? null : <SectionHeader title={t('agenda.whereCity')} />}
          <CityActivities
            t={t}
            activities={activities}
            filtering={filtering}
            clearHref={filterView.clearHref ?? AGENDA_PATH}
          />
        </section>
      ) : null}

      <PortalWhoHelps area="community" t={t} />
    </PageShell>
  )
}
