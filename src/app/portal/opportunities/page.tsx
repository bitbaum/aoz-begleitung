import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPortalResident } from '@/lib/portal-auth'
import { PageHeader, EmptyState } from '@/components/ui/Page'
import { getRequestTranslator } from '@/lib/i18n/request'
import {
  applicationStageLabel,
  openBoardEmptyKey,
  opportunityKindLabel,
  permitStatementLabel,
  residentContactHintKey,
  residentNextStepKey,
} from '@/lib/i18n/opportunity-labels'
import { residentOpportunityBoard } from '@/lib/data/opportunities'
import { answerProposal, expressInterest, withdrawInterest } from '@/lib/actions/opportunities'
import {
  APPLICATION_STAGE_BADGES,
  permitStatement,
  type ApplicationStageId,
  type OpportunityKindId,
} from '@/lib/config/opportunities'
import { formatDate } from '@/lib/utils/formatting'
import { BOARD_QUERY_MAX, boardQuery, searchOpenBoard } from '@/lib/opportunities/board-search'
import { ListingTaskMix } from '@/components/portal/ListingTaskMix'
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

type Props = {
  searchParams: Promise<{ ok?: string; error?: string; kind?: string; q?: string }>
}

/** URL params the actions redirect back with, mapped to what the reader sees. */
const OK_KEYS = {
  interest: 'opportunities.okInterest',
  withdrawn: 'opportunities.okWithdrawn',
  proposalAccepted: 'opportunities.okProposalAccepted',
  proposalDeclined: 'opportunities.okProposalDeclined',
} as const

const ERROR_KEYS = {
  unavailable: 'opportunities.errorUnavailable',
  full: 'opportunities.errorFull',
  locked: 'opportunities.errorLocked',
  failed: 'opportunities.errorFailed',
} as const

export default async function PortalOpportunitiesPage(props: Props) {
  const searchParams = await props.searchParams
  const resident = await getPortalResident()
  if (!resident) redirect('/login')

  // The translator first, because the board is resolved INTO this reader's
  // language server-side — the payload carries one language, not six.
  const { t, locale } = await getRequestTranslator()
  const [{ mine, open, publishedTotal }, params] = await Promise.all([
    residentOpportunityBoard(resident.id, locale),
    searchParams,
  ])

  const okKey =
    params.ok && params.ok in OK_KEYS ? OK_KEYS[params.ok as keyof typeof OK_KEYS] : null
  // One tap narrows the list to a kind of place. Offered only for kinds that
  // are actually open — a filter that leads to "nothing here" is a dead end.
  const kindsOpen = [...new Set(open.map((opportunity) => opportunity.kind as OpportunityKindId))]
  const kindFilter =
    params.kind && kindsOpen.includes(params.kind as OpportunityKindId)
      ? (params.kind as OpportunityKindId)
      : null
  const ofKind = kindFilter ? open.filter((opportunity) => opportunity.kind === kindFilter) : open
  // Typed words narrow what the chip left. One board for jobs, volunteering and
  // more, so a person can type "Küche" without knowing which desk owns it.
  const query = boardQuery(params.q)
  const shown = searchOpenBoard(ofKind, query)
  /** A chip keeps what was typed, so switching kinds does not erase a search. */
  const boardHref = (kind: OpportunityKindId | null) => {
    const next = new URLSearchParams()
    if (kind) next.set('kind', kind)
    if (query) next.set('q', query)
    const qs = next.toString()
    return qs ? `/portal/opportunities?${qs}` : '/portal/opportunities'
  }

  const errorKey =
    params.error && params.error in ERROR_KEYS
      ? ERROR_KEYS[params.error as keyof typeof ERROR_KEYS]
      : null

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
              const canWithdraw = application.createdBy === 'RESIDENT' && stage === 'INTERESTED'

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
                    {formatDate(application.stageChangedAt, LOCALES[locale].intlTag)}
                    {listing.machineTranslated ? ` · ${t('opportunities.machineTranslated')}` : ''}
                  </p>

                  {/* What happens now. A stage badge says where the thread is;
                      it does not say what this person should do about it, and
                      that is the only question they opened the page with. */}
                  <p className="text-sm text-ui-text mt-2">
                    {t(residentNextStepKey(step, Boolean(listing.startsAt)))}
                  </p>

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
                        <dd className="text-ui-text">
                          {formatDate(listing.startsAt, LOCALES[locale].intlTag)}
                        </dd>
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

                  <ListingTaskMix t={t} taskMix={listing.taskMix} />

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

                  {canWithdraw ? (
                    <form action={withdrawInterest} className="mt-3">
                      <input type="hidden" name="applicationId" value={application.id} />
                      <button type="submit" className="btn-ghost">
                        {t('opportunities.withdraw')}
                      </button>
                    </form>
                  ) : null}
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

      <section className="mb-8">
        <h2 className="text-lg font-semibold text-ui-text mb-3">{t('opportunities.open')}</h2>
        <nav aria-label={t('opportunities.filterLabel')} className="mb-4 flex flex-wrap gap-2">
          {[null, ...kindsOpen].map((kind) => {
            const active = kind === kindFilter
            return (
              <Link
                key={kind ?? 'all'}
                href={boardHref(kind)}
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
          // and the back button returns to the same search.
          <form
            method="get"
            action="/portal/opportunities"
            role="search"
            className="mb-4 flex flex-wrap gap-2"
          >
            {kindFilter ? <input type="hidden" name="kind" value={kindFilter} /> : null}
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
          </form>
        ) : null}
        {open.length > 0 && shown.length === 0 ? (
          <div className="card">
            <p className="text-sm text-ui-text">{t('opportunities.searchNoResults')}</p>
            <Link
              href={
                kindFilter ? `/portal/opportunities?kind=${kindFilter}` : '/portal/opportunities'
              }
              className="mt-2 inline-flex min-h-[44px] items-center text-brand-primary hover:underline"
            >
              {t('opportunities.searchClear')}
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
            {shown.map((opportunity) => {
              // Read WITH the kind: a work listing at the NONE default is
              // "not yet settled", never "Keine Bewilligung nötig".
              const permit = permitStatement(opportunity.kind, opportunity.permitRequirement)
              const full = opportunity.seatsLeft === 0

              return (
                <li key={opportunity.id} className="card">
                  <p className="eyebrow">
                    {opportunityKindLabel(t, opportunity.kind as OpportunityKindId)}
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
                  <ListingTaskMix t={t} taskMix={opportunity.taskMix} />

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
                      // that is not the same fact as "no seats left" — saying
                      // "0 frei" there would hide a place that is open.
                      opportunity.seatsLeft === null
                        ? null
                        : full
                          ? t('opportunities.seatsFull')
                          : `${t('opportunities.seatsFree')} ${opportunity.seatsLeft}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>

                  {full ? null : (
                    <form action={expressInterest} className="mt-3">
                      <input type="hidden" name="opportunityId" value={opportunity.id} />
                      {/* Neutral, not brand — this button repeats once per
                          listing, and brand red is rationed to the single
                          action that matters on a screen. */}
                      <button type="submit" className="btn-primary">
                        {t('opportunities.express')}
                      </button>
                    </form>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
