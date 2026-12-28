import type { Metadata } from 'next'
import { ACTIVITY_CATEGORY_VALUES, type ActivityCategory } from '@/lib/config/activities'
import { listActivities, suggestionsBy } from '@/lib/data/activities'
import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { db, resident as residentTable } from '@/lib/db'
import { EmptyState, PageHeader, PageShell, SectionHeader } from '@/components/ui/Page'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import { requireResidentCookie } from '@/lib/portal-auth'
import { listUnitEvents } from '@/lib/actions/events'
import { agendaTimeline, zurichDayKey } from '@/lib/agenda/timeline'
import { activityInterestView, myRecommendations } from '@/lib/agenda/interest'
import { formatWeekdayDate } from '@/lib/utils/local-time'
import { activityCategoryOptions } from '@/lib/i18n/activity-labels'
import { COMMUNITY_LANGUAGES, COMMUNITY_LANGUAGE_ENDONYMS } from '@/lib/config/directory'
import { FREIZEIT_COST_FILTERS, filterFreizeit, freizeitTowns } from '@/lib/activities/freizeit'
import { freizeitCostFilterLabel } from '@/lib/i18n/community-labels'
import { FilterBar, filterBarLabels } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { AGENDA_PATH, AGENDA_WHERE, type AgendaWhere } from '@/lib/config/agenda'
import { HouseEventCard, HouseEventCreate } from '@/components/portal/agenda/HouseEvents'
import { ActivityCard, ActivitySuggest } from '@/components/portal/agenda/CityActivities'
import { FreizeitDiscover } from '@/components/portal/agenda/FreizeitDiscover'
import { ForYou } from '@/components/portal/agenda/ForYou'
import { suggestForClient } from '@/lib/agenda/suggest'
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
 * Zürich (published activities), in ONE chronological list with a heading per
 * day; undated and already-running activities follow as «Regelmässig». They
 * were two pages, «Veranstaltungen» and
 * «Aktivitäten», that a resident had to know apart; their old addresses now
 * redirect here with the matching `where` facet.
 *
 * Activities are shared reference data, the same in both worlds; house events
 * are read for the reader's own flat only.
 */
export default async function PortalAgendaPage({ searchParams }: Props) {
  const residentCode = await requireResidentCookie('/login')
  const params = await searchParams
  const { t, locale } = await getRequestTranslator()
  const intlTag = LOCALES[locale].intlTag
  const me = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    columns: { id: true, isSimulated: true, interests: true, languages: true },
  })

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

  const [events, interest, recommendations, suggested] = await Promise.all([
    showHouse ? listUnitEvents(now) : Promise.resolve(null),
    me
      ? activityInterestView(
          me,
          activities.map((activity) => activity.id),
        )
      : Promise.resolve(null),
    me ? myRecommendations(me.id) : Promise.resolve(new Map<string, string | null>()),
    me && showCity ? suggestionsBy(me.id) : Promise.resolve([]),
  ])
  const placed = events !== null
  // «Für Sie passend»: only on the whole agenda, from everything published —
  // a filter narrows the list, not what fits the person. Rules, not AI.
  const suggestions =
    me && !where
      ? suggestForClient(
          { interests: me.interests, languages: me.languages ?? [] },
          published.map((activity) => ({
            ...activity,
            recommended: recommendations.has(activity.id),
          })),
          events?.upcoming ?? [],
          now,
          3,
        )
      : []
  const { dated, ongoing } = agendaTimeline(events?.upcoming ?? [], activities, now)
  const past = events?.past ?? []
  const viewerId = me?.id ?? null

  // One heading per Zurich day, above the first entry of that day.
  const datedRows = dated.map((entry, index) => {
    const previous = dated[index - 1]
    const newDay = !previous || zurichDayKey(previous.at) !== zurichDayKey(entry.at)
    return { entry, heading: newDay ? formatWeekdayDate(entry.at, intlTag) : null }
  })
  const nothing = dated.length === 0 && ongoing.length === 0

  return (
    <PageShell>
      <PageHeader title={t('agenda.title')} description={t('agenda.subtitle')} />

      <FilterBar
        labels={labels}
        view={filterView}
        result={`${labels.results}: ${dated.length + ongoing.length}`}
      />

      {me && !where ? (
        <ForYou t={t} intlTag={intlTag} suggestions={suggestions} interests={me.interests} />
      ) : null}

      {showHouse ? <HouseEventCreate placed={placed} t={t} /> : null}

      {nothing ? (
        <EmptyState
          title={filtering ? t('empty.filtered') : t('agenda.empty')}
          action={
            filtering ? (
              <Link
                href={filterView.clearHref ?? AGENDA_PATH}
                className="btn-outline min-h-[44px] inline-flex items-center"
              >
                {t('empty.clearFilters')}
              </Link>
            ) : undefined
          }
        />
      ) : null}

      {dated.length > 0 ? (
        <section data-guide="agenda" className="space-y-3" aria-label={t('agenda.title')}>
          {datedRows.map(({ entry, heading }) => (
            <div key={`${entry.kind}-${entry.item.id}`} className="space-y-2">
              {heading ? <SectionHeader title={heading} className="pt-2" /> : null}
              <p className="eyebrow">
                {entry.kind === 'house' ? t('agenda.whereHouse') : t('agenda.whereCity')}
              </p>
              {entry.kind === 'house' ? (
                <HouseEventCard
                  event={entry.item}
                  viewerId={viewerId}
                  isPast={false}
                  t={t}
                  intlTag={intlTag}
                />
              ) : (
                <ActivityCard
                  activity={entry.item}
                  mine={interest?.mine.get(entry.item.id)}
                  going={interest?.going.get(entry.item.id) ?? 0}
                  recommendedBy={recommendations.get(entry.item.id)}
                  t={t}
                />
              )}
            </div>
          ))}
        </section>
      ) : null}

      {/* Undated or already running: «whenever», after the «when». */}
      {ongoing.length > 0 ? (
        <section className="space-y-3">
          <SectionHeader title={t('agenda.ongoing')} />
          {ongoing.map((activity) => (
            <ActivityCard
              key={activity.id}
              activity={activity}
              mine={interest?.mine.get(activity.id)}
              going={interest?.going.get(activity.id) ?? 0}
              recommendedBy={recommendations.get(activity.id)}
              t={t}
            />
          ))}
        </section>
      ) : null}

      {/* Only when there is one — an empty «Vorbei» heading promises a history
          that does not exist yet. */}
      {past.length > 0 ? (
        <section className="space-y-3">
          <SectionHeader title={t('events.past')} />
          {past.map((event) => (
            <HouseEventCard
              key={event.id}
              event={event}
              viewerId={viewerId}
              isPast
              t={t}
              intlTag={intlTag}
            />
          ))}
        </section>
      ) : null}

      {showCity ? <FreizeitDiscover t={t} /> : null}

      {showCity ? <ActivitySuggest suggestions={suggested} t={t} /> : null}

      <PortalWhoHelps area="community" t={t} />
    </PageShell>
  )
}
