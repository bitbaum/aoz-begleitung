import Link from 'next/link'
import { ListingTaskMix } from '@/components/portal/ListingTaskMix'
import { logAppliedOnBoard } from '@/lib/actions/board'
import { answerProposal, withdrawInterest } from '@/lib/actions/opportunities'
import {
  APPLICATION_STAGE_BADGES,
  type ApplicationStageId,
  type OpportunityKindId,
} from '@/lib/config/opportunities'
import type { residentOpportunityBoard } from '@/lib/data/opportunities'
import type { Translator } from '@/lib/i18n'
import {
  applicationStageLabel,
  opportunityKindLabel,
  residentContactHintKey,
  residentNextStepKey,
} from '@/lib/i18n/opportunity-labels'
import { residentContactHint, residentNextStep } from '@/lib/opportunities/pipeline'
import { formatDate } from '@/lib/utils/formatting'

type MyApplication = Awaited<ReturnType<typeof residentOpportunityBoard>>['mine'][number]

/** One place the client is already in contact with, and what they do next. */
export function MyApplicationCard({
  application,
  checkInDue,
  applyDirectly,
  t,
  intlTag,
}: {
  application: MyApplication
  /** The trial has run long enough to ask how the place really was. */
  checkInDue: boolean
  applyDirectly: boolean
  t: Translator
  intlTag: string
}) {
  const stage = application.stage as ApplicationStageId
  // Read with WHO raised the thread, so a proposal from the team is not shown
  // as the client's own interest. @see lib/opportunities/pipeline.ts
  const step = residentNextStep(application, application.opportunity.status)
  const proposed = step === 'PROPOSED_TO_YOU'
  const gone = step === 'PLACE_GONE'
  const helper = step === 'WAITING_ON_STAFF' ? application.supportedBy?.name : null
  const contactHint = residentContactHint(stage)
  // Offered only where the server will allow it: your own interest, untouched.
  // Further along it is a conversation, and a button that quietly failed would
  // be worse than no button.
  const ownUntouched = application.createdBy === 'RESIDENT' && stage === 'INTERESTED'
  const listing = application.opportunity
  const contact = [listing.contactName, listing.contactPhone, listing.contactEmail]
    .filter(Boolean)
    .join(' · ')

  return (
    <li className="card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-medium text-ui-text">{listing.title}</p>
        {proposed ? (
          <span className="badge-info">{t('opportunities.proposalBadge')}</span>
        ) : gone ? null : (
          <span className={APPLICATION_STAGE_BADGES[stage]}>{applicationStageLabel(t, stage)}</span>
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
      {helper ? (
        <p className="mt-1 text-sm text-ui-muted">
          {t('opportunities.lookedAfterBy')} {helper}
        </p>
      ) : null}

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
        <div className="mt-3 flex flex-wrap items-start gap-2">
          <form action={answerProposal} data-guide="offer-answer">
            <input type="hidden" name="applicationId" value={application.id} />
            <button type="submit" name="answer" value="ACCEPTED" className="btn-primary">
              {t('opportunities.proposalAccept')}
            </button>
          </form>
          {/* A «no» ends the thread, so one stray tap must not be enough. */}
          <details>
            <summary className="btn-outline cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              {t('opportunities.proposalDecline')}
            </summary>
            <form action={answerProposal} className="mt-2 space-y-2">
              <input type="hidden" name="applicationId" value={application.id} />
              <p className="text-sm text-ui-text">{t('opportunities.proposalDeclineAsk')}</p>
              <button type="submit" name="answer" value="DECLINED" className="btn-outline">
                {t('opportunities.proposalDeclineYes')}
              </button>
            </form>
          </details>
        </div>
      ) : null}

      {/* Where, when and what: folded, because the next step above
          is the question people open this page with. */}
      <details className="mt-1">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-action">
          {t('opportunities.showDetails')}
        </summary>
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
      </details>

      {/* Present only once the server sent it — before ACCEPTED
          these fields are stripped from the row, not hidden here.
          @see lib/opportunities/pipeline.ts */}
      {contact ? (
        <div className="mt-3 tile p-3">
          <p className="eyebrow">{t('opportunities.contactTitle')}</p>
          <p className="mt-1 text-sm text-ui-text">{contact}</p>
          {contactHint ? (
            <p className="mt-1 text-xs text-ui-muted">{t(residentContactHintKey(contactHint))}</p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {applyDirectly && ownUntouched && !gone ? (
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
}
