import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPortalResident } from '@/lib/portal-auth'
import { PageHeader, EmptyState } from '@/components/ui/Page'
import { DateInput } from '@/components/ui/DateInput'
import { getRequestTranslator } from '@/lib/i18n/request'
import {
  applicationStageLabel,
  openBoardEmptyKey,
  opportunityKindLabel,
  permitLetterLabel,
  permitStatementLabel,
  programmeLabel,
  residentContactHintKey,
  residentNextStepKey,
} from '@/lib/i18n/opportunity-labels'
import { residentOpportunityBoard } from '@/lib/data/opportunities'
import {
  clientCheckInsAnswered,
  externalApplicationsFor,
  foundListingsBy,
  ownPermitLetter,
} from '@/lib/data/board'
import { answerProposal, expressInterest, withdrawInterest } from '@/lib/actions/opportunities'
import { chooseBoardPermit, logAppliedOnBoard, logExternalApplication } from '@/lib/actions/board'
import {
  APPLICATION_STAGE_BADGES,
  permitStatement,
  type ApplicationStageId,
  type OpportunityKindId,
} from '@/lib/config/opportunities'
import { CEFR_LEVELS } from '@/lib/config/learning'
import { readProgramme, PROGRAMMES, type ProgrammeId } from '@/lib/config/programmes'
import { CLIENT_PERMIT_LETTERS, eligibilityLabel, hiddenByDefault } from '@/lib/config/work-permits'
import { formatDate } from '@/lib/utils/formatting'
import { BOARD_QUERY_MAX, boardQuery, searchOpenBoard } from '@/lib/opportunities/board-search'
import {
  BOARD_PERMIT_COOKIE,
  BOARD_PERMIT_PARAM,
  HOURS_LIMITS,
  boardFilterHref,
  filterBoard,
  permitLetterFor,
} from '@/lib/opportunities/board-filters'
import { getSupportLevel, mayApplyDirectly } from '@/lib/opportunities/support-level'
import { trialCheckInDue } from '@/lib/opportunities/trial'
import { ListingTaskMix } from '@/components/portal/ListingTaskMix'
import { EligibilityNote } from '@/components/portal/EligibilityNote'
import { LOCALES } from '@/lib/i18n/locales'
import {
  openBoardEmptyState,
  residentContactHint,
  residentNextStep,
} from '@/lib/opportunities/pipeline'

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

  const cookieStore = await cookies()
  const [{ mine, open, publishedTotal }, finds, external, ownLetter] = await Promise.all([
    residentOpportunityBoard(resident.id, locale, { withOpenContact: applyDirectly }),
    foundListingsBy(resident.id),
    externalApplicationsFor(resident.id),
    ownPermitLetter(resident.id),
  ])
  const answered = await clientCheckInsAnswered(
    mine.filter((a) => a.stage === 'STARTED').map((a) => a.id),
  )

  // The permit letter is the reader's own choice: URL, then what they chose
  // before on this device, then their own permit fact if they entered one.
  const letter = permitLetterFor({
    param: first(params[BOARD_PERMIT_PARAM]) || null,
    cookie: cookieStore.get(BOARD_PERMIT_COOKIE)?.value ?? null,
    ownFact: ownLetter,
  })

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

  const kindFacet = filtered.query.facets.kind?.[0] ?? null
  const kindsOpen = [...new Set(open.map((o) => o.kind as OpportunityKindId))]
  const facetHref = (facet: string, value: string | null) =>
    boardFilterHref(params, filtered.spec, filtered.query, facet, value)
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
  const narrowed = filtered.narrowed || Boolean(query)
  /** Params carried through the permit chooser, so choosing keeps the filters. */
  const keepParams = Object.entries(params).filter(
    ([key, value]) => !['ok', 'error', BOARD_PERMIT_PARAM].includes(key) && first(value),
  )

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
            {mine.map((application) => {
              const stage = application.stage as ApplicationStageId
              // What this person should do now — read with WHO raised the
              // thread, so a proposal from the team is not shown as the
              // client's own interest. @see lib/opportunities/pipeline.ts
              const step = residentNextStep(application)
              const proposed = step === 'PROPOSED_TO_YOU'
              const contactHint = residentContactHint(stage)
              // Offered only where the server will actually allow it: your own
              // interest, untouched. Anything further along is a conversation
              // that has started, and a button that quietly failed would be
              // worse than no button.
              const ownUntouched = application.createdBy === 'RESIDENT' && stage === 'INTERESTED'
              const checkInDue = trialCheckInDue(application, answered.has(application.id))

              const listing = application.opportunity
              const contact = [listing.contactName, listing.contactPhone, listing.contactEmail]
                .filter(Boolean)
                .join(' · ')

              return (
                <li key={application.id} className="card">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-ui-text">{listing.title}</p>
                    {proposed ? (
                      <span className="badge-info">{t('opportunities.proposalBadge')}</span>
                    ) : (
                      <span className={APPLICATION_STAGE_BADGES[stage]}>
                        {applicationStageLabel(t, stage)}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-ui-muted mt-1">
                    {listing.organisation}
                    {' · '}
                    {opportunityKindLabel(t, listing.kind as OpportunityKindId)}
                    {' · '}
                    {formatDate(application.stageChangedAt, intlTag)}
                    {listing.machineTranslated ? ` · ${t('opportunities.machineTranslated')}` : ''}
                  </p>

                  {/* What happens now. A stage badge says where the thread is;
                      it does not say what this person should do about it, and
                      that is the only question they opened the page with. */}
                  <p className="text-sm text-ui-text mt-2">
                    {t(residentNextStepKey(step, Boolean(listing.startsAt)))}
                  </p>

                  {/* The trial check-in: about the listing, never the person. */}
                  {checkInDue ? (
                    <div className="alert-info mt-3">
                      <p className="text-sm">{t('board.checkInPrompt')}</p>
                      <Link
                        href={`/portal/opportunities/check-in/${application.id}`}
                        className="btn-primary mt-2 inline-flex min-h-[44px] items-center"
                      >
                        {t('board.checkInOpen')}
                      </Link>
                    </div>
                  ) : null}

                  {proposed ? (
                    <form action={answerProposal} className="mt-3 flex flex-wrap gap-2">
                      <input type="hidden" name="applicationId" value={application.id} />
                      <button type="submit" name="answer" value="ACCEPTED" className="btn-primary">
                        {t('opportunities.proposalAccept')}
                      </button>
                      <button type="submit" name="answer" value="DECLINED" className="btn-outline">
                        {t('opportunities.proposalDecline')}
                      </button>
                    </form>
                  ) : null}

                  {/* The practical facts. All of these were already loaded and
                      none of them was rendered, so somebody who had been
                      ACCEPTED could not find out where to go or when. */}
                  <dl className="mt-3 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                    {listing.location ? (
                      <div>
                        <dt className="eyebrow">{t('opportunities.where')}</dt>
                        <dd className="text-ui-text">{listing.location}</dd>
                      </div>
                    ) : null}
                    {listing.startsAt ? (
                      <div>
                        <dt className="eyebrow">{t('opportunities.starts')}</dt>
                        <dd className="text-ui-text">{formatDate(listing.startsAt, intlTag)}</dd>
                      </div>
                    ) : null}
                    {listing.schedule ? (
                      <div>
                        <dt className="eyebrow">{t('opportunities.when')}</dt>
                        <dd className="text-ui-text">{listing.schedule}</dd>
                      </div>
                    ) : null}
                    {listing.hoursPerWeek ? (
                      <div>
                        <dt className="eyebrow">{t('opportunities.perWeek')}</dt>
                        <dd className="numeric text-ui-text">{listing.hoursPerWeek}</dd>
                      </div>
                    ) : null}
                  </dl>

                  <ListingTaskMix t={t} taskMix={listing.taskMix} typicalDay={listing.typicalDay} />

                  {/* Present only once the server sent it — before ACCEPTED
                      these fields are stripped from the row, not hidden here.
                      @see lib/opportunities/pipeline.ts */}
                  {contact ? (
                    <div className="mt-3 rounded-lg border border-ui-border bg-ui-subtle p-3">
                      <p className="eyebrow">{t('opportunities.contactTitle')}</p>
                      <p className="mt-1 text-sm text-ui-text">{contact}</p>
                      {contactHint ? (
                        <p className="mt-1 text-xs text-ui-muted">
                          {t(residentContactHintKey(contactHint))}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {applyDirectly && ownUntouched ? (
                      <form action={logAppliedOnBoard}>
                        <input type="hidden" name="opportunityId" value={listing.id} />
                        <button type="submit" className="btn-outline">
                          {t('board.iApplied')}
                        </button>
                      </form>
                    ) : null}
                    {ownUntouched ? (
                      <form action={withdrawInterest}>
                        <input type="hidden" name="applicationId" value={application.id} />
                        <button type="submit" className="btn-ghost">
                          {t('opportunities.withdraw')}
                        </button>
                      </form>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <p className="text-sm text-ui-muted mt-3">
          {t('opportunities.evidenceHint')}{' '}
          <Link
            href="/portal/learning"
            className="text-brand-primary hover:underline inline-flex min-h-[44px] items-center"
          >
            {t('opportunities.toLearning')}
          </Link>
        </p>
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

        {/* Your permit, your view. Not stored as a fact about you — a
            preference on this device, changeable any time. */}
        <form action={chooseBoardPermit} className="card mb-4 space-y-2">
          <label htmlFor="board-permit" className="block text-sm font-medium text-ui-text">
            {t('board.permitTitle')}
          </label>
          <p className="text-xs text-ui-muted">{t('board.permitHint')}</p>
          {keepParams.map(([key, value]) => (
            <input key={key} type="hidden" name={`keep_${key}`} value={first(value)} />
          ))}
          <div className="flex flex-wrap gap-2">
            <select
              id="board-permit"
              name={BOARD_PERMIT_PARAM}
              defaultValue={letter ?? ''}
              className="input min-h-[44px] min-w-0 flex-1"
            >
              <option value="">{t('board.permitNone')}</option>
              {CLIENT_PERMIT_LETTERS.map((value) => (
                <option key={value} value={value}>
                  {permitLetterLabel(t, value)}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-outline">
              {t('board.permitApply')}
            </button>
          </div>
        </form>

        <nav aria-label={t('opportunities.filterLabel')} className="mb-4 flex flex-wrap gap-2">
          {[null, ...kindsOpen].map((kind) => {
            const active = kind === kindFacet
            return (
              <Link
                key={kind ?? 'all'}
                href={facetHref('kind', kind)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[44px] items-center rounded-lg border px-4 text-sm font-medium ${
                  active
                    ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                    : 'border-ui-border text-ui-muted hover:text-ui-text'
                }`}
              >
                {kind ? opportunityKindLabel(t, kind) : t('opportunities.filterAll')}
              </Link>
            )
          })}
          {/* Activities are the other half of "places I could go" — the same
                catalogue on the staff side. One link, so a resident does not
                have to know the two are stored apart. */}
          <Link
            href="/portal/activities"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-ui-border px-4 text-sm font-medium text-ui-muted hover:text-ui-text"
          >
            {t('nav.activities')}
          </Link>
        </nav>

        {open.length > 0 ? (
          // A plain GET form: works without JavaScript, the URL is shareable,
          // and the back button returns to the same search and filters.
          <form
            method="get"
            action="/portal/opportunities"
            role="search"
            className="mb-4 space-y-3"
          >
            {kindFacet ? <input type="hidden" name="kind" value={kindFacet} /> : null}
            {letter ? <input type="hidden" name={BOARD_PERMIT_PARAM} value={letter} /> : null}
            <div className="flex flex-wrap gap-2">
              <label htmlFor="board-search" className="sr-only">
                {t('opportunities.searchLabel')}
              </label>
              <input
                id="board-search"
                type="search"
                name="q"
                defaultValue={query}
                maxLength={BOARD_QUERY_MAX}
                placeholder={t('opportunities.searchPlaceholder')}
                className="input min-h-[44px] min-w-0 flex-1"
              />
              <button type="submit" className="btn-outline">
                {t('opportunities.searchSubmit')}
              </button>
            </div>
            <details open={filtered.narrowed && !kindFacet ? true : undefined}>
              <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-sm text-brand-primary">
                {t('board.filtersTitle')}
              </summary>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="block text-sm text-ui-text">{t('board.filterProgramme')}</span>
                  <select
                    name="prog"
                    defaultValue={filtered.query.facets.prog?.[0] ?? ''}
                    className="input min-h-[44px]"
                  >
                    <option value="">{t('board.filterAny')}</option>
                    {PROGRAMMES.filter((p) => (filtered.counts.prog?.[p] ?? 0) > 0).map((p) => (
                      <option key={p} value={p}>
                        {programmeLabel(t, p)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm text-ui-text">{t('board.filterTown')}</span>
                  <select
                    name="town"
                    defaultValue={filtered.query.facets.town?.[0] ?? ''}
                    className="input min-h-[44px]"
                  >
                    <option value="">{t('board.filterAny')}</option>
                    {Object.keys(filtered.counts.town ?? {}).map((town) => (
                      <option key={town} value={town}>
                        {town}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm text-ui-text">{t('board.filterGerman')}</span>
                  <select
                    name="de"
                    defaultValue={filtered.query.facets.de?.[0] ?? ''}
                    className="input min-h-[44px]"
                  >
                    <option value="">{t('board.filterAny')}</option>
                    {CEFR_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="block text-sm text-ui-text">{t('board.filterHours')}</span>
                  <select
                    name="hours"
                    defaultValue={filtered.query.facets.hours?.[0] ?? ''}
                    className="input min-h-[44px]"
                  >
                    <option value="">{t('board.filterAny')}</option>
                    {HOURS_LIMITS.map((limit) => (
                      <option key={limit} value={limit}>
                        {limit}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="submit" className="btn-outline">
                  {t('board.filterApply')}
                </button>
                {narrowed ? (
                  <Link
                    href={
                      letter
                        ? `/portal/opportunities?${BOARD_PERMIT_PARAM}=${letter}`
                        : '/portal/opportunities'
                    }
                    className="inline-flex min-h-[44px] items-center text-sm text-brand-primary hover:underline"
                  >
                    {t('board.filterClear')}
                  </Link>
                ) : null}
              </div>
            </details>
          </form>
        ) : null}

        {hidden.length > 0 ? (
          <p className="mb-4 text-sm text-ui-muted">
            {hidden.length} {t('board.hiddenCount')}{' '}
            <Link
              href={showHref(true)}
              className="inline-flex min-h-[44px] items-center text-brand-primary hover:underline"
            >
              {t('board.showHidden')}
            </Link>
          </p>
        ) : letter && showHidden ? (
          <p className="mb-4 text-sm">
            <Link
              href={showHref(false)}
              className="inline-flex min-h-[44px] items-center text-brand-primary hover:underline"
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
              href={
                letter
                  ? `/portal/opportunities?${BOARD_PERMIT_PARAM}=${letter}`
                  : '/portal/opportunities'
              }
              className="mt-2 inline-flex min-h-[44px] items-center text-brand-primary hover:underline"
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
          <ul className="space-y-3">
            {shown.map(({ row: opportunity, label }) => {
              // Read WITH the kind: a work listing at the NONE default is
              // "not yet settled", never "Keine Bewilligung nötig".
              const permit = permitStatement(opportunity.kind, opportunity.permitRequirement)
              const programme = readProgramme(opportunity.programme) as ProgrammeId | null
              const contact = [
                opportunity.contactName,
                opportunity.contactPhone,
                opportunity.contactEmail,
              ]
                .filter(Boolean)
                .join(' · ')

              return (
                <li key={opportunity.id} className="card">
                  <p className="eyebrow">
                    {opportunityKindLabel(t, opportunity.kind as OpportunityKindId)}
                    {programme ? ` · ${programmeLabel(t, programme)}` : ''}
                  </p>
                  <p className="font-medium text-ui-text mt-1">{opportunity.title}</p>
                  <p className="text-sm text-ui-muted mt-1">
                    {opportunity.organisation}
                    {opportunity.location ? ` · ${opportunity.location}` : ''}
                  </p>
                  <p className="text-sm text-ui-text mt-2 leading-relaxed">
                    {opportunity.description}
                  </p>

                  {/* Read before "Ich habe Interesse", not after a trial. */}
                  <ListingTaskMix
                    t={t}
                    taskMix={opportunity.taskMix}
                    typicalDay={opportunity.typicalDay}
                  />

                  {/* Said, not implied. The reader is the person best placed to
                      judge whether a machine translation is good enough here,
                      and they can only do that if they know it is one — the
                      same honesty the language picker already applies to the
                      interface itself. */}
                  {opportunity.machineTranslated && opportunity.original ? (
                    <details className="mt-2">
                      <summary className="flex min-h-[44px] cursor-pointer items-center text-xs text-ui-muted">
                        {t('opportunities.machineTranslated')} · {t('opportunities.showOriginal')}
                      </summary>
                      <div className="mt-2 rounded-lg border border-ui-border bg-ui-subtle p-3">
                        <p className="eyebrow">{t('opportunities.originalTitle')}</p>
                        {/* lang + dir so a screen reader switches voice, and so
                            German inside an RTL card is not laid out backwards. */}
                        <p lang="de" dir="ltr" className="mt-1 text-sm font-medium text-ui-text">
                          {opportunity.original.title}
                        </p>
                        <p
                          lang="de"
                          dir="ltr"
                          className="mt-1 text-sm leading-relaxed text-ui-text"
                        >
                          {opportunity.original.description}
                        </p>
                      </div>
                    </details>
                  ) : null}

                  <p className="mt-3">
                    {/* Never machine-translated. This sentence is a statement
                        about what the place requires and is hand-translated per
                        locale in the dictionaries. @see lib/opportunities/translation.ts */}
                    <span className={permit.badge}>
                      {permitStatementLabel(t, opportunity.kind, opportunity.permitRequirement)}
                    </span>
                  </p>

                  {/* What usually applies with the reader's own permit — a label,
                      always with "check with your team first". */}
                  <EligibilityNote t={t} label={label} />

                  <p className="text-xs text-ui-muted mt-2">
                    {[
                      opportunity.germanLevel
                        ? `${t('opportunities.germanLevel')} ${opportunity.germanLevel}`
                        : null,
                      opportunity.hoursPerWeek
                        ? `${opportunity.hoursPerWeek} ${t('opportunities.perWeek')}`
                        : null,
                      opportunity.schedule,
                      // null seats means the listing never stated a number, and
                      // that is not the same fact as "no seats left". A taken
                      // place is not on this board at all.
                      opportunity.seatsLeft === null
                        ? null
                        : `${t('opportunities.seatsFree')} ${opportunity.seatsLeft}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>

                  {/* Only for a client who chose to search on their own. */}
                  {applyDirectly && (contact || opportunity.website) ? (
                    <div className="mt-3 rounded-lg border border-ui-border bg-ui-subtle p-3">
                      <p className="eyebrow">{t('board.applyDirectTitle')}</p>
                      <p className="mt-1 text-xs text-ui-muted">{t('board.applyDirectHint')}</p>
                      {contact ? <p className="mt-1 text-sm text-ui-text">{contact}</p> : null}
                      {opportunity.website ? (
                        <a
                          href={opportunity.website}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="mt-1 inline-flex min-h-[44px] items-center text-sm text-brand-primary hover:underline"
                        >
                          {t('board.website')}
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <form action={expressInterest}>
                      <input type="hidden" name="opportunityId" value={opportunity.id} />
                      {/* Neutral, not brand — this button repeats once per
                          listing, and brand red is rationed to the single
                          action that matters on a screen. */}
                      <button type="submit" className="btn-primary">
                        {t('opportunities.express')}
                      </button>
                    </form>
                    {applyDirectly ? (
                      <form action={logAppliedOnBoard}>
                        <input type="hidden" name="opportunityId" value={opportunity.id} />
                        <button type="submit" className="btn-outline">
                          {t('board.iApplied')}
                        </button>
                      </form>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <div className="card mt-4">
          <p className="text-sm text-ui-text">{t('board.foundCtaHint')}</p>
          <Link
            href="/portal/opportunities/new"
            className="mt-2 inline-flex min-h-[44px] items-center text-brand-primary hover:underline"
          >
            {t('board.foundCta')}
          </Link>
        </div>
      </section>

      {/* Applications made anywhere — the coach's record stays complete
          without the coach typing it. Everyone may, whatever their level. */}
      <section id="applied-elsewhere" className="mb-8">
        <h2 className="text-lg font-semibold text-ui-text mb-1">{t('board.elsewhereTitle')}</h2>
        <p className="text-sm text-ui-muted mb-3">{t('board.elsewhereHint')}</p>
        <form
          action={logExternalApplication}
          className="card grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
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
    </div>
  )
}
