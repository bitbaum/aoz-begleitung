import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { requirePermission } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { SheetLink } from '@/components/ui/Sheet'
import { BoardSwitcher } from '@/components/ui/BoardSwitcher'
import { catalogueTabs } from '@/lib/config/catalogue'
import { resolveIntegrationBoard, type IntegrationBoardId } from '@/lib/config/integration-boards'
import {
  boardOpportunityKinds,
  OPPORTUNITY_KIND_ICONS,
  OPPORTUNITY_KIND_LABELS,
  OPPORTUNITY_STATUSES,
  OPPORTUNITY_STATUS_BADGES,
  OPPORTUNITY_STATUS_LABELS,
  permitStatement,
  type OpportunityKindId,
  type OpportunityStatusId,
} from '@/lib/config/opportunities'
import { countActive, listOpportunities, opportunityStats } from '@/lib/data/opportunities'
import { openSeats } from '@/lib/opportunities/pipeline'
import { isAwaitingAnswer } from '@/lib/jobcoach/queue'
import { OPPORTUNITIES_ADMIN_LABELS as L } from '@/lib/constants'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import { listingSources, oldestPendingCorrection, pendingCorrectionCount } from '@/lib/data/board'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const LIST_SPEC = urlSpec([
  { key: 'kind', options: Object.keys(OPPORTUNITY_KIND_LABELS) },
  { key: 'status', options: OPPORTUNITY_STATUSES },
])

function firstParam(value?: string | string[]): string {
  return Array.isArray(value) ? value[0] || '' : value || ''
}

export default async function OpportunitiesPage({ searchParams }: Props) {
  const staff = await requirePermission('opportunities:read')
  const canWrite = hasPermission(staff, 'opportunities:write')
  const params = await searchParams

  const listQuery = parseListQuery(params, LIST_SPEC)
  const query = listQuery.q
  const status = chosen(listQuery, 'status') as OpportunityStatusId | undefined
  const kind = chosen(listQuery, 'kind') as OpportunityKindId | undefined

  // No `?board=` means nobody has chosen, so the role answers. The Jobcoach opens on
  // work, the Freiwilligenarbeit coordinator on volunteering, the all-domains Betreuerin on everything — and each of them
  // stops setting the same filter on every visit.
  const board = resolveIntegrationBoard(firstParam(params.board), staff.role)
  const boardKinds = boardOpportunityKinds(board)

  // Suggested jobs are paid work: the volunteering half has none.
  const showsLeads = canWrite && board !== 'volunteering'

  const [stats, { rows: opportunities, total }, corrections] = await Promise.all([
    // Applicant counts, stats and corrections only count the viewer's world.
    opportunityStats(staff, boardKinds),
    listOpportunities({ status, kind, kinds: boardKinds, query }, staff, shownRows(params)),
    pendingCorrectionCount(staff),
  ])
  const correctionAt = corrections > 0 ? await oldestPendingCorrection(staff) : null
  // Where each listing came from: a client's find or a partner's link waits
  // for this desk's review, and says so on its row.
  const sources = await listingSources(
    opportunities.map((o) => o.id),
    staff,
  )

  // The board is not a filter to reset — it is where this coach works. Clearing
  // filters must land them back on their own half, not on everybody's.
  const hasFilters = Boolean(status || kind || query)
  const boardHref = (next: IntegrationBoardId) => {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (kind) params.set('kind', kind)
    if (query) params.set('q', query)
    params.set('board', next)
    return `/opportunities?${params.toString()}`
  }

  const filterView = listkitFilterBar({
    path: '/opportunities',
    params,
    spec: LIST_SPEC,
    query: listQuery,
    search: { label: L.filterSearch, placeholder: L.filterSearchPlaceholder },
    facets: [
      {
        key: 'kind',
        label: L.filterKind,
        display: 'select',
        anyLabel: L.filterAll,
        options: Object.entries(OPPORTUNITY_KIND_LABELS).map(([value, label]) => ({
          value,
          label,
        })),
      },
      {
        key: 'status',
        label: L.filterStatus,
        display: 'select',
        anyLabel: L.filterAll,
        options: Object.entries(OPPORTUNITY_STATUS_LABELS).map(([value, label]) => ({
          value,
          label,
        })),
      },
    ],
  })

  return (
    <PageShell>
      <PageHeader
        title={L.pageTitle}
        description={L.pageDescription}
        actions={
          canWrite ? (
            <>
              <ButtonLink href="/opportunities/partners" variant="outline">
                {B.partnersNav}
              </ButtonLink>
              {showsLeads ? (
                <ButtonLink href="/opportunities/suggestions" variant="outline">
                  {L.suggestionsAction}
                </ButtonLink>
              ) : null}
              <ButtonLink href="/opportunities/new">{L.newAction}</ButtonLink>
            </>
          ) : undefined
        }
      />

      {corrections > 0 ? (
        <p className="alert-warning" role="status">
          {corrections} {B.correctionsPending}{' '}
          {correctionAt ? (
            <Link
              href={`/opportunities/${correctionAt}#rueckmeldungen`}
              className="inline-flex min-h-[44px] items-center font-medium underline"
            >
              {L.open}
            </Link>
          ) : null}
        </p>
      ) : null}

      <BoardSwitcher
        label={L.boardSwitcherLabel}
        current={board}
        items={catalogueTabs({
          boardHref,
          canReadListings: true,
          canReadActivities: hasPermission(staff, 'activities:read'),
        })}
      />

      <StatStrip>
        <StatCard label={L.statTotal} value={stats.total} />
        <StatCard label={L.statPublished} value={stats.published} />
        <StatCard label={L.statDrafts} value={stats.drafts} />
        <StatCard label={L.statActivePeople} value={stats.activePeople} />
        <StatCard label={L.statOpenThreads} value={stats.openThreads} />
        {/* The only one of these six where a person, not a process, is
            waiting. @see lib/jobcoach/queue.ts */}
        <StatCard label={L.statAwaiting} value={stats.awaitingAnswer} />
      </StatStrip>

      {/* `board` is not a filter: it is where this coach works, so the bar
          carries it through every change and "clear all" keeps it. */}
      <FilterBar labels={STAFF_FILTER_LABELS} view={filterView} />

      {opportunities.length === 0 ? (
        <EmptyState
          title={hasFilters ? L.noResults : L.emptyTitle}
          description={hasFilters ? undefined : L.emptyBody}
          action={
            hasFilters ? (
              <ButtonLink href={filterView.clearHref ?? '/opportunities'} variant="outline">
                {L.filterReset}
              </ButtonLink>
            ) : canWrite ? (
              <ButtonLink href="/opportunities/new" variant="outline">
                {L.emptyAction}
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <div className="sheet">
          {opportunities.map((opportunity) => {
            const Icon = OPPORTUNITY_KIND_ICONS[opportunity.kind]
            const free = openSeats(
              opportunity,
              opportunity.applications.map((a) => a.stage),
            )
            const active = countActive(opportunity.applications)
            const waiting = opportunity.applications.filter(isAwaitingAnswer).length
            const source = sources.get(opportunity.id)
            const facts = [
              OPPORTUNITY_KIND_LABELS[opportunity.kind],
              permitStatement(opportunity.kind, opportunity.permitRequirement).label,
              opportunity.germanLevel ? `${L.germanLevel} ${opportunity.germanLevel}` : null,
              // null seats means the listing never stated a number: rendering
              // that as "0 frei" would hide the place.
              free === null ? L.seatsUnknown : free === 0 ? L.seatsFull : `${free} ${L.seatsFree}`,
              active > 0 ? `${active} ${L.peopleUnderway}` : null,
            ]
            return (
              <SheetLink
                key={opportunity.id}
                href={`/opportunities/${opportunity.id}`}
                leading={<Icon className="h-5 w-5 shrink-0 text-action" aria-hidden="true" />}
                title={opportunity.title}
                detail={
                  <>
                    <span className="block">
                      {[opportunity.organisation, opportunity.location, opportunity.schedule]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <span className="block">{facts.filter(Boolean).join(' · ')}</span>
                  </>
                }
                trailing={
                  <span className="flex flex-wrap gap-1.5 sm:justify-end">
                    {/* First: it is the reason to open this row today. */}
                    {waiting > 0 ? (
                      <span className="chip chip-warning">
                        {waiting} {L.awaitingAnswer}
                      </span>
                    ) : null}
                    {source ? (
                      <span className="chip chip-info">
                        {source === 'CLIENT' ? B.chipFromClient : B.chipFromPartner}
                      </span>
                    ) : null}
                    {opportunity.takenAt ? (
                      <span className="chip chip-neutral">{B.chipTaken}</span>
                    ) : null}
                    {opportunity.status !== 'PUBLISHED' ? (
                      <span className={`badge ${OPPORTUNITY_STATUS_BADGES[opportunity.status]}`}>
                        {OPPORTUNITY_STATUS_LABELS[opportunity.status]}
                      </span>
                    ) : null}
                  </span>
                }
              />
            )
          })}
        </div>
      )}
      <ShowMore path="/opportunities" params={params} shown={opportunities.length} total={total} />
    </PageShell>
  )
}
