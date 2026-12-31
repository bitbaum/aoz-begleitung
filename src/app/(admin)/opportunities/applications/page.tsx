import { STAFF_INTL } from '@/lib/config/staff-language'
import { ClientProposalBadge } from '@/components/opportunities/ApplicantPipeline'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { requirePermission } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { ClaimRequest } from '@/components/opportunities/ClaimRequest'
import { PreparedFold } from '@/components/prepared/PreparedFold'
import { prepareApplications } from '@/lib/prepared/load'
import type { Prepared } from '@/lib/prepared/types'
import { BoardSwitcher } from '@/components/ui/BoardSwitcher'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { listkitFilterBar, urlSpec } from '@/components/lists/filter-model'
import { ApplicationStageControls } from '@/components/opportunities/ApplicationStageControls'
import {
  INTEGRATION_BOARD_IDS,
  resolveViewerIntegrationBoard,
  type IntegrationBoardId,
} from '@/lib/config/integration-boards'
import {
  APPLICATION_STAGE_BADGES,
  APPLICATION_STAGE_LABELS,
  APPLICATIONS_REVIEW_PATH,
  boardOpportunityKinds,
} from '@/lib/config/opportunities'
import { listApplicationsForReview, listingsForReview } from '@/lib/data/opportunities'
import {
  AWAITING_GROUP_ID,
  daysSince,
  groupApplicationsForReview,
  type ReviewGroup,
} from '@/lib/opportunities/review'
import type { ReviewApplicationRow } from '@/lib/data/opportunities'
import { residentName } from '@/lib/utils/resident-name'
import { OPPORTUNITIES_ADMIN_LABELS as L } from '@/lib/constants'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import { recentExternalApplications } from '@/lib/data/board'
import type { NamedResident } from '@/lib/utils/resident-name'
// Applications and external applications are people: only the viewer's world.
import type { WorldViewer } from '@/lib/simulation/world'

export const metadata: Metadata = { title: L.reviewTitle }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ board?: string | string[]; listing?: string | string[] }>
}

function firstParam(value?: string | string[]): string {
  return Array.isArray(value) ? value[0] || '' : value || ''
}

function ReviewRow({
  row,
  awaiting,
  answer,
  first,
  canWrite,
}: {
  row: ReviewApplicationRow
  awaiting: boolean
  /** The reply to this request, already written. */
  answer: Prepared | undefined
  first: boolean
  canWrite: boolean
}) {
  // An unanswered request has waited since it was raised; anything else has
  // been where it is since it last moved.
  const since = daysSince(awaiting ? row.createdAt : row.stageChangedAt)

  return (
    <li data-guide="application" className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2">
        <Link
          href={`/residents/${row.resident.id}`}
          className="inline-flex min-h-[44px] items-center font-medium text-ui-text hover:text-action"
        >
          {residentName(row.resident)}
        </Link>
        <span className={`badge ${APPLICATION_STAGE_BADGES[row.stage]}`}>
          {APPLICATION_STAGE_LABELS[row.stage]}
        </span>
        <ClientProposalBadge application={row} />
        {row.learningRecord ? <span className="chip chip-success">{L.evidenceCreated}</span> : null}
      </div>

      <Link
        href={`/opportunities/${row.opportunity.id}`}
        className="inline-flex min-h-[44px] max-w-full items-center text-sm text-ui-text hover:text-action"
      >
        <span className="truncate">
          {row.opportunity.title}
          <span className="text-ui-muted"> · {row.opportunity.organisation}</span>
        </span>
      </Link>

      <p className="text-xs text-ui-muted">
        <span className="numeric">{L.reviewSince(since)}</span>
        {' · '}
        {L.supportedBy}: {row.supportedBy?.name ?? L.supportedByNobody}
      </p>

      {row.note ? <p className="mt-2 text-sm text-ui-text">{row.note}</p> : null}

      {/* The next-step buttons below claim it too, as a side effect. */}
      {answer ? (
        <PreparedFold prepared={answer} open={first} />
      ) : canWrite && awaiting ? (
        <ClaimRequest applicationId={row.id} />
      ) : null}

      {canWrite ? (
        <ApplicationStageControls
          applicationId={row.id}
          stage={row.stage}
          listingStatus={row.opportunity.status}
          quiet={awaiting}
        />
      ) : null}
    </li>
  )
}

function ReviewSection({
  group,
  total,
  answers,
  canWrite,
}: {
  group: ReviewGroup<ReviewApplicationRow>
  /** How many are in this group; its rows are the latest of them. */
  total: number
  answers: ReadonlyMap<string, Prepared>
  canWrite: boolean
}) {
  const awaiting = group.id === AWAITING_GROUP_ID
  const rows = (
    <ul className="mt-3 divide-y divide-ui-border">
      {group.rows.map((row, index) => (
        <ReviewRow
          key={row.id}
          row={row}
          awaiting={awaiting}
          answer={answers.get(row.id)}
          first={index === 0}
          canWrite={canWrite}
        />
      ))}
    </ul>
  )

  // Finished threads and people who have started stay reachable but folded:
  // nobody on them waits for the next step.
  if (group.closed || group.id === 'STARTED') {
    return (
      <section className="card" aria-label={group.label}>
        <details>
          <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ui-text">{group.label}</h2>
            <span className="numeric text-sm text-ui-muted">{total}</span>
          </summary>
          {rows}
        </details>
      </section>
    )
  }

  return (
    <section className="card" aria-label={group.label}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ui-text">{group.label}</h2>
        <span className={`numeric ${awaiting ? 'chip chip-warning' : 'text-sm text-ui-muted'}`}>
          {total}
        </span>
      </div>
      {awaiting ? <p className="mt-1 text-sm text-ui-muted">{L.awaitingHint}</p> : null}
      {rows}
    </section>
  )
}

export default async function ApplicationsReviewPage({ searchParams }: Props) {
  const staff = await requirePermission('opportunities:read')
  const canWrite = hasPermission(staff, 'opportunities:write')
  const params = await searchParams

  // No `?board=` means the viewer's reach answers: a Jobcoach reviews jobs,
  // the Freiwilligenarbeit coordinator volunteering, ALL_DOMAINS everything —
  // the same split the Eingang uses for whose requests are whose.
  const board = resolveViewerIntegrationBoard(firstParam(params.board), staff)
  const kinds = boardOpportunityKinds(board)

  // A listing from another board (an old link, a switched board) is ignored
  // rather than shown empty, which would read as "nobody applied".
  const listingParam = firstParam(params.listing)
  const listings = await listingsForReview(kinds, staff, listingParam)
  const listing = listings.find((row) => row.id === listingParam) ?? null

  const perGroup = shownRows(params)
  const { rows: applications, totals } = await listApplicationsForReview({
    kinds,
    opportunityId: listing?.id,
    viewer: staff satisfies WorldViewer,
    perGroup,
  })
  const groups = groupApplicationsForReview(applications)
  const waiting = groups.find((group) => group.id === AWAITING_GROUP_ID)?.rows ?? []
  const answers = await prepareApplications(staff, canWrite ? waiting.map((row) => row.id) : [])
  // Applications made elsewhere are job applications: the job coach's half.
  const external = board === 'volunteering' ? [] : await recentExternalApplications(staff)

  const boardHref = (next: IntegrationBoardId) => `${APPLICATIONS_REVIEW_PATH}?board=${next}`

  return (
    <PageShell>
      <PageHeader title={L.reviewTitle} description={L.reviewDescription} />

      <BoardSwitcher
        label={L.boardSwitcherLabel}
        current={board}
        items={INTEGRATION_BOARD_IDS.map((id) => ({
          id,
          label: L.boards[id],
          href: boardHref(id),
        }))}
      />

      {listings.length > 0 ? (
        // `board` is carried, not filtered: narrowing to a listing keeps it.
        <FilterBar
          labels={STAFF_FILTER_LABELS}
          view={listkitFilterBar({
            path: APPLICATIONS_REVIEW_PATH,
            params,
            spec: urlSpec([{ key: 'listing', options: listings.map((row) => row.id) }]),
            facets: [
              {
                key: 'listing',
                label: L.reviewListingFilter,
                display: 'select',
                anyLabel: L.reviewAllListings,
                options: listings.map((row) => ({ value: row.id, label: row.title })),
              },
            ],
          })}
        />
      ) : null}

      {groups.length === 0 ? (
        <EmptyState title={listing ? L.reviewEmptyFiltered : L.reviewEmpty} />
      ) : (
        <div data-guide="applications" className="space-y-6 sm:space-y-8">
          {groups.map((group) => (
            <ReviewSection
              key={group.id}
              group={group}
              total={totals.get(group.id) ?? group.rows.length}
              answers={answers}
              canWrite={canWrite}
            />
          ))}
        </div>
      )}

      <ShowMore
        path={APPLICATIONS_REVIEW_PATH}
        params={params}
        shown={perGroup}
        total={Math.max(0, ...totals.values())}
      />

      {/* Applications clients made elsewhere and logged themselves («Ich habe
          mich beworben bei …»), so the record is complete without the coach
          typing it. Not tied to a listing, so not filtered by one. */}
      {!listing && external.length > 0 ? (
        <section className="card">
          <h2 className="text-base font-semibold text-ui-text">{B.externalTitle}</h2>
          <p className="mt-1 text-sm text-ui-muted">{B.externalHint}</p>
          <ul className="mt-3 divide-y divide-ui-border">
            {external.map((entry) => (
              <li key={entry.id} className="py-2 text-sm">
                <span className="font-medium text-ui-text">
                  {entry.resident
                    ? residentName(entry.resident as unknown as NamedResident)
                    : B.sourceFinderGone}
                </span>
                <span className="text-ui-muted">
                  {' · '}
                  {entry.employer}
                  {entry.position ? ` · ${entry.position}` : ''}
                  {' · '}
                  {new Intl.DateTimeFormat(STAFF_INTL, { dateStyle: 'medium' }).format(
                    new Date(`${entry.appliedOn}T12:00:00Z`),
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageShell>
  )
}
