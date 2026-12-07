import type { Metadata } from 'next'
import { OpportunityFormFields } from '@/components/opportunities/OpportunityFormFields'
import { PageHeader, SectionHeader } from '@/components/ui/Page'
import { submitHostCheckIn, submitPartnerListing } from '@/lib/actions/board'
import { OPPORTUNITY_KIND_LABELS, type OpportunityKindId } from '@/lib/config/opportunities'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import { partnerBoard } from '@/lib/data/board'
import { resolvePartnerLink } from '@/lib/opportunities/partner-links'
import { TRIAL_CONTINUE_ANSWERS, TRIAL_MATCH_ANSWERS } from '@/lib/opportunities/trial'

export const dynamic = 'force-dynamic'
// The token is in the URL: never indexed, never sent on as a referrer.
export const metadata: Metadata = {
  title: B.partnerPageTitle,
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

type Props = {
  params: Promise<{ token: string }>
  searchParams: Promise<{ ok?: string; error?: string }>
}

function formatDay(value: Date): string {
  return new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' }).format(value)
}

const MATCH = {
  YES: B.checkInMatchYes,
  PARTLY: B.checkInMatchPartly,
  NO: B.checkInMatchNo,
} as const
const CONTINUE = {
  YES: B.checkInContinueYes,
  NO: B.checkInContinueNo,
  UNSURE: B.checkInContinueUnsure,
} as const

/**
 * What an organisation sees through its link: a form to post a place (it
 * waits for staff approval), its listings with whether each is live, and how
 * many people are interested — a COUNT, never a name. A started placement can
 * be checked in on by date, anonymously.
 */
export default async function PartnerPage({ params, searchParams }: Props) {
  const { token } = await params
  const { ok, error } = await searchParams
  const link = await resolvePartnerLink(token)

  if (!link) {
    return (
      <div className="card">
        <h1 className="text-lg font-semibold text-ui-text">{B.partnerLinkInvalidTitle}</h1>
        <p className="mt-2 text-sm text-ui-muted">{B.partnerLinkInvalid}</p>
      </div>
    )
  }

  const listings = await partnerBoard(link.id)
  const action = submitPartnerListing.bind(null, token)
  const checkIn = submitHostCheckIn.bind(null, token)

  return (
    <>
      <PageHeader title={link.organisation} description={B.partnerPageLead} />

      {ok === 'checkIn' ? (
        <p className="alert-success" role="status">
          {B.partnerCheckInThanks}
        </p>
      ) : null}
      {error ? (
        <p className="alert-error" role="alert">
          {B.partnerActionFailed}
        </p>
      ) : null}

      <section className="card">
        <SectionHeader title={B.partnerListingsTitle} description={B.partnerListingsHint} />
        {listings.length === 0 ? (
          <p className="mt-3 text-sm text-ui-muted">{B.partnerListingsEmpty}</p>
        ) : (
          <ul className="mt-3 divide-y divide-ui-border">
            {listings.map((listing) => (
              <li key={listing.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-ui-text">{listing.title}</p>
                  <span className="chip chip-neutral">
                    {OPPORTUNITY_KIND_LABELS[listing.kind as OpportunityKindId] ?? listing.kind}
                  </span>
                  <span className={`chip ${listing.open ? 'chip-success' : 'chip-neutral'}`}>
                    {listing.status === 'DRAFT'
                      ? B.partnerStatusDraft
                      : listing.status === 'ARCHIVED'
                        ? B.partnerStatusArchived
                        : listing.open
                          ? B.partnerStatusLive
                          : B.partnerStatusTaken}
                  </span>
                </div>
                <p className="mt-1 text-sm text-ui-muted">
                  {listing.interestCount} {B.partnerInterestCount}
                </p>

                {listing.started.map((started) => (
                  <div
                    key={started.applicationId}
                    className="mt-3 rounded-lg border border-ui-border p-3"
                  >
                    <p className="text-sm font-medium text-ui-text">
                      {B.partnerStartedOn} {formatDay(started.startedAt)}
                    </p>
                    {started.answered ? (
                      <p className="mt-1 text-sm text-ui-muted">{B.partnerCheckInDone}</p>
                    ) : (
                      <form action={checkIn} className="mt-2 space-y-3">
                        <input type="hidden" name="applicationId" value={started.applicationId} />
                        <fieldset>
                          <legend className="text-sm text-ui-text">{B.hostQuestionMatch}</legend>
                          <div className="mt-1 flex flex-wrap gap-3">
                            {TRIAL_MATCH_ANSWERS.map((answer) => (
                              <label
                                key={answer}
                                className="inline-flex min-h-[44px] items-center gap-2 text-sm"
                              >
                                <input
                                  type="radio"
                                  name="matchesDescription"
                                  value={answer}
                                  required
                                />
                                {MATCH[answer]}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                        <fieldset>
                          <legend className="text-sm text-ui-text">{B.hostQuestionContinue}</legend>
                          <div className="mt-1 flex flex-wrap gap-3">
                            {TRIAL_CONTINUE_ANSWERS.map((answer) => (
                              <label
                                key={answer}
                                className="inline-flex min-h-[44px] items-center gap-2 text-sm"
                              >
                                <input
                                  type="radio"
                                  name="wantsToContinue"
                                  value={answer}
                                  required
                                />
                                {CONTINUE[answer]}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm">
                          <input type="checkbox" name="listingWrong" />
                          {B.hostQuestionWrong}
                        </label>
                        <label className="block space-y-1.5">
                          <span className="block text-sm text-ui-text">{B.hostQuestionNote}</span>
                          <textarea name="note" maxLength={1000} rows={2} className="input" />
                        </label>
                        <button type="submit" className="btn-primary min-h-[44px]">
                          {B.hostCheckInSubmit}
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <SectionHeader title={B.partnerPostTitle} description={B.partnerPostHint} />
        <OpportunityFormFields
          action={action}
          cancelHref={`/partner/${encodeURIComponent(token)}`}
          audience="partner"
          aiEndpoint={`/api/partner/${encodeURIComponent(token)}/form-assist`}
          fixedOrganisation={link.organisation}
        />
      </section>
    </>
  )
}
