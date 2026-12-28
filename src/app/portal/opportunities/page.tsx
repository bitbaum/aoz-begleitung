import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FilterBar, filterBarLabels } from '@/components/lists/FilterBar'
import { listkitFilterBar } from '@/components/lists/filter-model'
import { AppliedElsewhere } from '@/components/portal/opportunities/AppliedElsewhere'
import { MyApplicationCard } from '@/components/portal/opportunities/MyApplicationCard'
import { OpenListingCard } from '@/components/portal/opportunities/OpenListingCard'
import { PermitLine } from '@/components/portal/opportunities/PermitLine'
import { PortalWhoHelps } from '@/components/portal/PortalWhoHelps'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { CEFR_LEVELS } from '@/lib/config/learning'
import type { OpportunityKindId } from '@/lib/config/opportunities'
import { PROGRAMMES } from '@/lib/config/programmes'
import { eligibilityLabel, hiddenByDefault } from '@/lib/config/work-permits'
import {
  clientCheckInsAnswered,
  externalApplicationsFor,
  foundListingsBy,
  ownPermitLetter,
} from '@/lib/data/board'
import { loadCareerProfile } from '@/lib/career/data'
import { residentOpportunityBoard } from '@/lib/data/opportunities'
import { LOCALES } from '@/lib/i18n/locales'
import {
  openBoardEmptyKey,
  opportunityKindLabel,
  programmeLabel,
} from '@/lib/i18n/opportunity-labels'
import { getRequestTranslator } from '@/lib/i18n/request'
import { rankPlaces, wishesOf } from '@/lib/match/jobs'
import { HOURS_LIMITS, filterBoard } from '@/lib/opportunities/board-filters'
import { BOARD_QUERY_MAX, boardQuery, searchOpenBoard } from '@/lib/opportunities/board-search'
import { openBoardEmptyState } from '@/lib/opportunities/pipeline'
import { getSupportLevel, mayApplyDirectly } from '@/lib/opportunities/support-level'
import { trialCheckInDue } from '@/lib/opportunities/trial'
import { getPortalResident } from '@/lib/portal-auth'
import { formatDate } from '@/lib/utils/formatting'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.opportunities') }
}
export const dynamic = 'force-dynamic'

type Params = Record<string, string | string[] | undefined>
type Props = { searchParams: Promise<Params> }

/** URL params the actions redirect back with, mapped to what the reader sees. */
const OK_KEYS = {
  interest: 'opportunities.okInterest',
  withdrawn: 'opportunities.okWithdrawn',
  proposalAccepted: 'opportunities.okProposalAccepted',
  proposalDeclined: 'opportunities.okProposalDeclined',
  found: 'board.okFound',
  applied: 'board.okApplied',
  appliedElsewhere: 'board.okAppliedElsewhere',
  checkIn: 'board.okCheckIn',
} as const

const ERROR_KEYS = {
  unavailable: 'opportunities.errorUnavailable',
  full: 'opportunities.errorFull',
  locked: 'opportunities.errorLocked',
  failed: 'opportunities.errorFailed',
  appliedMissing: 'board.errorAppliedMissing',
} as const

/** Places shown as suiting the reader; the rest follow on the board. */
const SUITED_SHOWN = 3

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

const FIND_STATUS_KEYS = {
  DRAFT: 'board.findInReview',
  PUBLISHED: 'board.findPublished',
  ARCHIVED: 'board.findArchived',
} as const

export default async function PortalOpportunitiesPage(props: Props) {
  const params = await props.searchParams
  const resident = await getPortalResident()
  if (!resident) redirect('/login')

  // The translator first, because the board is resolved INTO this reader's
  // language server-side — the payload carries one language, not six.
  const { t, locale } = await getRequestTranslator()
  const intlTag = LOCALES[locale].intlTag

  // What help this client asked for. ON_MY_OWN sees a listing's contact and
  // applies directly; everyone else keeps contact-after-acceptance.
  const applyDirectly = mayApplyDirectly(await getSupportLevel(resident.id))

  const [{ mine, open, publishedTotal }, finds, external, letter, { profile }] = await Promise.all([
    residentOpportunityBoard(resident.id, locale, { withOpenContact: applyDirectly }),
    foundListingsBy(resident.id),
    externalApplicationsFor(resident.id),
    ownPermitLetter(resident.id),
    loadCareerProfile(resident.id),
  ])
  const answered = await clientCheckInsAnswered(
    mine.filter((a) => a.stage === 'STARTED').map((a) => a.id),
  )

  const okParam = first(params.ok)
  const okKey = okParam in OK_KEYS ? OK_KEYS[okParam as keyof typeof OK_KEYS] : null
  const errorParam = first(params.error)
  const errorKey =
    errorParam in ERROR_KEYS ? ERROR_KEYS[errorParam as keyof typeof ERROR_KEYS] : null

  // Facets (listkit), then words (searchkit), then the reader's permit view.
  const filtered = filterBoard(open, params)
  const query = boardQuery(params.q)
  const searched = searchOpenBoard(filtered.rows, query)
  const labelled = searched.map((row) => ({
    row,
    label: eligibilityLabel(
      {
        kind: row.kind,
        hoursPerWeek: row.hoursPerWeek,
        permitRequirement: row.permitRequirement,
        programme: row.programme,
      },
      letter,
    ),
  }))
  const showHidden = first(params.show) === 'all'
  const hidden = letter && !showHidden ? labelled.filter((x) => hiddenByDefault(x.label)) : []
  const shown = labelled.filter((x) => !hidden.includes(x))

  // What suits them comes first, with the reasons, until they search or filter.
  const wishes = wishesOf(profile)
  const saysWhat = wishes.goalTasks.length + wishes.goalRoles.length > 0
  const fits = new Map(
    rankPlaces(
      shown.map(({ row }) => ({ ...row, title: row.original?.title ?? row.title })),
      wishes,
    ).map(({ place, fit }) => [place.id, fit]),
  )
  const narrowed = searched.length < open.length
  const suited = narrowed
    ? []
    : [...fits.keys()]
        .slice(0, SUITED_SHOWN)
        .flatMap((id) => shown.filter(({ row }) => row.id === id))
  const others = shown.filter((x) => !suited.includes(x))
  const card = ({ row, label }: (typeof shown)[number]) => (
    <OpenListingCard
      key={row.id}
      opportunity={row}
      label={label}
      hasLetter={letter !== null}
      applyDirectly={applyDirectly}
      fit={fits.get(row.id) ?? null}
      t={t}
    />
  )

  const kindsOpen = [...new Set(open.map((o) => o.kind as OpportunityKindId))]
  const filterLabels = filterBarLabels(t)
  const filterView = listkitFilterBar({
    path: '/portal/opportunities',
    params,
    spec: filtered.spec,
    query: filtered.query,
    // Outcome banners from the last action are not part of a filter.
    drop: ['ok', 'error'],
    search: {
      label: t('opportunities.searchLabel'),
      placeholder: t('opportunities.searchPlaceholder'),
      maxLength: BOARD_QUERY_MAX,
    },
    facets: [
      {
        key: 'kind',
        label: t('opportunities.filterLabel'),
        anyLabel: t('opportunities.filterAll'),
        options: kindsOpen.map((kind) => ({ value: kind, label: opportunityKindLabel(t, kind) })),
      },
      {
        key: 'prog',
        label: t('board.filterProgramme'),
        display: 'select',
        anyLabel: t('board.filterAny'),
        options: PROGRAMMES.filter((p) => (filtered.counts.prog?.[p] ?? 0) > 0).map((p) => ({
          value: p,
          label: programmeLabel(t, p),
        })),
      },
      {
        key: 'town',
        label: t('board.filterTown'),
        display: 'select',
        anyLabel: t('board.filterAny'),
        options: Object.keys(filtered.counts.town ?? {}).map((town) => ({
          value: town,
          label: town,
        })),
      },
      {
        key: 'de',
        label: t('board.filterGerman'),
        display: 'select',
        anyLabel: t('board.filterAny'),
        options: CEFR_LEVELS.map((level) => ({ value: level, label: level })),
      },
      {
        key: 'hours',
        label: t('board.filterHours'),
        display: 'select',
        anyLabel: t('board.filterAny'),
        options: HOURS_LIMITS.map((limit) => ({ value: limit, label: limit })),
      },
    ],
  })
  // The search box's own text is the one searchkit read; show it, not a re-parse.
  if (filterView.search) filterView.search.value = query
  const showHref = (show: boolean) => {
    const next = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (key === 'show' || key === 'ok' || key === 'error') continue
      const v = first(value)
      if (v) next.set(key, v)
    }
    if (show) next.set('show', 'all')
    const qs = next.toString()
    return qs ? `/portal/opportunities?${qs}` : '/portal/opportunities'
  }
  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={t('opportunities.title')}
          description={t('opportunities.subtitle')}
          backHref="/portal"
          backLabel={t('nav.overview')}
        />
      </div>

      {okKey ? (
        <p className="alert-success mb-6" role="status">
          {t(okKey)}
        </p>
      ) : null}
      {errorKey ? (
        <p className="alert-error mb-6" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      <section className="mb-8">
        <h2 className="text-lg font-semibold text-ui-text mb-3">{t('opportunities.yours')}</h2>
        {mine.length === 0 ? (
          <p className="text-sm text-ui-muted">{t('opportunities.yoursEmpty')}</p>
        ) : (
          <ul className="space-y-3">
            {mine.map((application) => (
              <MyApplicationCard
                key={application.id}
                application={application}
                checkInDue={trialCheckInDue(application, answered.has(application.id))}
                applyDirectly={applyDirectly}
                t={t}
                intlTag={intlTag}
              />
            ))}
          </ul>
        )}

        <p className="text-sm text-ui-muted mt-3">
          {t('opportunities.evidenceHint')}{' '}
          <Link
            href="/portal/learning"
            className="text-action hover:underline inline-flex min-h-[44px] items-center"
          >
            {t('opportunities.toLearning')}
          </Link>
        </p>
        <Link href="/portal/arbeit" className="btn-outline mt-2">
          {t('ready.title')}
        </Link>
      </section>

      {finds.length > 0 ? (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-ui-text mb-3">{t('board.yourFinds')}</h2>
          <ul className="space-y-2">
            {finds.map((find) => (
              <li key={find.id} className="card flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-ui-text">{find.opportunity.title}</span>
                <span className="text-xs text-ui-muted">
                  {t(
                    FIND_STATUS_KEYS[find.opportunity.status as keyof typeof FIND_STATUS_KEYS] ??
                      'board.findInReview',
                  )}
                  {' · '}
                  {formatDate(find.createdAt, intlTag)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div data-guide="board">
        {suited.length > 0 ? (
          <section id="passend" className="mb-8 scroll-mt-20">
            <h2 className="text-lg font-semibold text-ui-text">{t('board.fitsTitle')}</h2>
            <p className="mb-3 text-sm text-ui-muted">{t('board.fitsHint')}</p>
            <ul className="space-y-3">{suited.map(card)}</ul>
          </section>
        ) : null}
        {!saysWhat && open.length > 0 ? (
          <section id="passend" className="card mb-8 scroll-mt-20">
            <p className="text-sm text-ui-text">{t('board.fitsAsk')}</p>
            <Link href="/portal/profile/career" className="btn-primary mt-3">
              {t('board.fitsAskAction')}
            </Link>
          </section>
        ) : null}

        <section className="mb-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-ui-text">{t('opportunities.open')}</h2>
            <Link
              href="/portal/opportunities/new"
              className="btn-outline inline-flex min-h-[44px] items-center"
            >
              {t('board.foundCta')}
            </Link>
          </div>

          {open.length > 0 ? <PermitLine letter={letter} t={t} /> : null}

          {open.length > 0 ? (
            <FilterBar
              className="mb-4"
              labels={filterLabels}
              view={filterView}
              result={`${filterLabels.results}: ${shown.length}`}
            />
          ) : null}
          {hidden.length > 0 ? (
            <p className="mb-4 text-sm text-ui-muted">
              {hidden.length} {t('board.hiddenCount')}{' '}
              <Link
                href={showHref(true)}
                className="inline-flex min-h-[44px] items-center text-action hover:underline"
              >
                {t('board.showHidden')}
              </Link>
            </p>
          ) : letter && showHidden ? (
            <p className="mb-4 text-sm">
              <Link
                href={showHref(false)}
                className="inline-flex min-h-[44px] items-center text-action hover:underline"
              >
                {t('board.hideAgain')}
              </Link>
            </p>
          ) : null}

          {open.length > 0 && searched.length === 0 ? (
            <div className="card">
              <p className="text-sm text-ui-text">
                {query ? t('opportunities.searchNoResults') : t('board.filterNoResults')}
              </p>
              <Link
                href={filterView.clearHref ?? '/portal/opportunities'}
                className="mt-2 inline-flex min-h-[44px] items-center text-action hover:underline"
              >
                {t('board.filterClear')}
              </Link>
            </div>
          ) : null}
          {open.length === 0 ? (
            <EmptyState
              title={t(
                openBoardEmptyKey(
                  openBoardEmptyState(open.length, publishedTotal) ?? 'NONE_PUBLISHED',
                ),
              )}
            />
          ) : (
            <ul className="space-y-3">{others.map(card)}</ul>
          )}
          {/* Activities are the other half of "places I could go" — the same
            catalogue on the staff side. One link, so a resident does not have
            to know the two are stored apart. Not a filter: another page. */}
          <p className="mt-4 text-sm">
            <Link
              href="/portal/agenda?where=city"
              className="inline-flex min-h-[44px] items-center text-action hover:underline"
            >
              {t('nav.activities')}
            </Link>
          </p>
        </section>
      </div>

      <AppliedElsewhere external={external} t={t} intlTag={intlTag} />

      <div className="mt-8">
        <PortalWhoHelps area="integration" t={t} />
      </div>
    </div>
  )
}
