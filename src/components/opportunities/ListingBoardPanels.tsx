/**
 * The S1 board panels on a listing's staff page: where it came from, whether
 * it is still on the open board, and what trial check-ins said about it.
 *
 * Server components; the buttons are plain forms bound to server actions.
 */

import { STAFF_INTL } from '@/lib/config/staff-language'
import Link from '@/components/ui/Link'
import { SectionHeader } from '@/components/ui/Page'
import { decideCorrection, setListingTaken } from '@/lib/actions/board'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import type { ListingSource } from '@/lib/data/board'
import { reviewDeskFor } from '@/lib/opportunities/found'
import type { TrialContinueAnswer, TrialMatchAnswer } from '@/lib/opportunities/trial'

function formatDay(value: Date): string {
  return new Intl.DateTimeFormat(STAFF_INTL, { dateStyle: 'medium' }).format(value)
}

/** Where a draft came from — the finder is named here, to staff only. */
export function ListingSourcePanel({
  opportunityId,
  kind,
  source,
}: {
  opportunityId: string
  kind: string
  source: ListingSource
}) {
  const desk = reviewDeskFor(kind) === 'job' ? B.deskJob : B.deskVolunteering
  return (
    <section className="card">
      <SectionHeader
        title={source.kind === 'CLIENT' ? B.sourceClientTitle : B.sourcePartnerTitle}
        description={`${B.sourceReviewHint} ${desk}.`}
      />
      {source.kind === 'CLIENT' ? (
        <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="eyebrow">{B.sourceFinder}</dt>
            <dd className="mt-1 text-sm text-ui-text">
              {source.finderName ?? B.sourceFinderGone} · {formatDay(source.createdAt)}
            </dd>
            <dd className="mt-1 text-xs text-ui-muted">{B.sourceFinderPrivate}</dd>
          </div>
          {source.sourceUrl ? (
            <div>
              <dt className="eyebrow">{B.sourceLink}</dt>
              <dd className="mt-1 break-all text-sm">
                <a
                  href={source.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="text-action hover:underline"
                >
                  {source.sourceUrl}
                </a>
              </dd>
            </div>
          ) : null}
          {source.sourceText ? (
            <div className="sm:col-span-2">
              <dt className="eyebrow">{B.sourceText}</dt>
              <dd className="mt-1 whitespace-pre-line tile p-3 text-sm text-ui-text">
                {source.sourceText}
              </dd>
            </div>
          ) : null}
          {source.hasPhoto ? (
            <div className="sm:col-span-2">
              <dt className="eyebrow">{B.sourcePhoto}</dt>
              <dd className="mt-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private, uncached staff route */}
                <img
                  src={`/opportunities/${opportunityId}/fund-foto`}
                  alt={B.sourcePhotoAlt}
                  className="max-h-96 tile"
                />
                <p className="mt-1 text-xs text-ui-muted">{B.sourcePhotoDeleted}</p>
              </dd>
            </div>
          ) : null}
          <p className="text-xs text-ui-muted sm:col-span-2">
            {source.aiDrafted ? B.sourceAiDrafted : B.sourceNotAiDrafted}
          </p>
        </dl>
      ) : (
        <p className="mt-3 text-sm text-ui-text">
          {source.organisation}
          {source.revoked ? ` · ${B.partnerRevoked}` : ''}
        </p>
      )}
    </section>
  )
}

/** Mark taken / open again — the open board's second exit besides full seats. */
export function ListingTakenControl({
  opportunityId,
  takenAt,
  full,
}: {
  opportunityId: string
  takenAt: Date | null
  full: boolean
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-ui-muted">
        {takenAt ? `${B.takenSince} ${formatDay(takenAt)}` : full ? B.takenBySeats : B.onOpenBoard}
      </span>
      <form action={setListingTaken.bind(null, opportunityId, !takenAt)}>
        <button type="submit" className="btn-outline min-h-[44px]">
          {takenAt ? B.reopen : B.markTaken}
        </button>
      </form>
    </div>
  )
}

const MATCH_LABELS: Record<TrialMatchAnswer, string> = {
  YES: B.checkInMatchYes,
  PARTLY: B.checkInMatchPartly,
  NO: B.checkInMatchNo,
}
const CONTINUE_LABELS: Record<TrialContinueAnswer, string> = {
  YES: B.checkInContinueYes,
  NO: B.checkInContinueNo,
  UNSURE: B.checkInContinueUnsure,
}

export interface FeedbackProps {
  opportunityId: string
  canWrite: boolean
  checkIns: {
    id: string
    createdAt: Date
    respondent: 'CLIENT' | 'HOST'
    matchesDescription: TrialMatchAnswer
    wantsToContinue: TrialContinueAnswer
    listingWrong: boolean
    note: string | null
  }[]
  corrections: {
    id: string
    createdAt: Date
    text: string
    status: 'PENDING' | 'CONFIRMED' | 'DISMISSED'
  }[]
}

/** What trials said about this listing, and the corrections waiting on it. */
export function ListingFeedbackPanel({
  opportunityId,
  canWrite,
  checkIns,
  corrections,
}: FeedbackProps) {
  if (checkIns.length === 0 && corrections.length === 0) return null
  const pending = corrections.filter((c) => c.status === 'PENDING')
  return (
    <section id="rueckmeldungen" className="card scroll-mt-20">
      <SectionHeader title={B.feedbackTitle} description={B.feedbackHint} />
      {pending.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {pending.map((correction) => (
            <li key={correction.id} className="alert-warning">
              <p className="text-sm">{correction.text}</p>
              <p className="mt-1 text-xs">{formatDay(correction.createdAt)}</p>
              {canWrite ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <form action={decideCorrection.bind(null, correction.id, 'CONFIRMED')}>
                    <button type="submit" className="btn-primary min-h-[44px]">
                      {B.correctionConfirm}
                    </button>
                  </form>
                  <form action={decideCorrection.bind(null, correction.id, 'DISMISSED')}>
                    <button type="submit" className="btn-ghost min-h-[44px]">
                      {B.correctionDismiss}
                    </button>
                  </form>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {checkIns.length > 0 ? (
        <ul className="mt-4 divide-y divide-ui-border">
          {checkIns.map((checkIn) => (
            <li key={checkIn.id} className="py-3 text-sm">
              <p className="font-medium text-ui-text">
                {checkIn.respondent === 'HOST' ? B.checkInHost : B.checkInClient} ·{' '}
                {formatDay(checkIn.createdAt)}
              </p>
              <p className="text-ui-muted">
                {B.checkInMatch}: {MATCH_LABELS[checkIn.matchesDescription]} · {B.checkInContinue}:{' '}
                {CONTINUE_LABELS[checkIn.wantsToContinue]}
                {checkIn.listingWrong ? ` · ${B.checkInListingWrong}` : ''}
              </p>
              {checkIn.note ? <p className="mt-1 text-ui-text">{checkIn.note}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 text-xs text-ui-muted">
        <Link
          href={`/opportunities/${opportunityId}/edit`}
          className="inline-flex min-h-[44px] items-center text-action hover:underline"
        >
          {B.feedbackEdit}
        </Link>
      </p>
    </section>
  )
}
