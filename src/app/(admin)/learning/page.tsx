import { FoldSection } from '@/components/ui/FoldSection'
import { SheetLink } from '@/components/ui/Sheet'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import type { Metadata } from 'next'
import Link from 'next/link'
import { hasPermission, requirePermission } from '@/lib/auth'
import { listLearningBoard } from '@/lib/actions/learning'
import { PageHeader } from '@/components/ui/Page'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { IntegrationBoard } from '@/components/learning/IntegrationBoard'
import { BoardSwitcher } from '@/components/ui/BoardSwitcher'
import {
  INTEGRATION_BOARD_IDS,
  resolveIntegrationBoard,
  type IntegrationBoardId,
} from '@/lib/config/integration-boards'
import {
  LEARNING_CATEGORIES,
  LEARNING_CATEGORY_LABELS,
  LEARNING_AREA_NAME,
  LEARNING_LABELS,
  LEARNING_STATUSES,
  LEARNING_STATUS_LABELS,
  type LearningCategoryId,
  type LearningStatusId,
} from '@/lib/config/learning'
import { residentName } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: LEARNING_AREA_NAME }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** `ALL` in an old link is not an option, so it parses as "no filter" — same list. */
const LIST_SPEC = urlSpec([
  { key: 'status', options: LEARNING_STATUSES },
  { key: 'source', options: ['RESIDENT', 'STAFF'] },
  { key: 'category', options: LEARNING_CATEGORIES },
  { key: 'mine', options: ['1', '0'] },
])

function firstParam(value?: string | string[]): string {
  return Array.isArray(value) ? value[0] || '' : value || ''
}

function boardTitle(board: IntegrationBoardId): string {
  if (board === 'job') return LEARNING_LABELS.boardJob
  if (board === 'volunteering') return LEARNING_LABELS.boardVolunteering
  return LEARNING_LABELS.boardOverview
}

export default async function LearningQueuePage({ searchParams }: Props) {
  const staff = await requirePermission('learning:read')
  const params = await searchParams
  const role = staff.role
  const shown = shownRows(params)

  const board = resolveIntegrationBoard(firstParam(params.board), role)
  // Keys on SCOPE, not role. It read `role === 'ADMIN'` — a role retired when
  // the three axes landed — so the all-domains Betreuerin (BETREUUNG + ALL_DOMAINS, the shape
  // that replaced ADMIN for oversight) silently defaulted to their own caseload,
  // while the dashboard tile counting the same records keys on scope. That tile
  // and the page it links to reported different numbers.
  const mineDefault = staff.scope === 'ALL_DOMAINS' ? '0' : '1'
  const listQuery = parseListQuery(params, LIST_SPEC)
  const mine = chosen(listQuery, 'mine') ?? mineDefault
  const status = (chosen(listQuery, 'status') ?? 'ALL') as LearningStatusId | 'ALL'
  const query = listQuery.q
  const source = (chosen(listQuery, 'source') ?? 'ALL') as 'RESIDENT' | 'STAFF' | 'ALL'
  const category = (chosen(listQuery, 'category') ?? 'ALL') as LearningCategoryId | 'ALL'

  const hasActiveFilters =
    status !== 'ALL' ||
    query.length > 0 ||
    source !== 'ALL' ||
    category !== 'ALL' ||
    mine !== mineDefault

  // «Kein Deutsch-Test erfasst» is a task list and excludes placeholder
  // profiles IN the query (`missingGermanTestFilter`), so its limit counts
  // real people. @see lib/actions/learning.ts
  const { records, missingGerman, stats } = await listLearningBoard({
    board,
    status,
    query,
    mineOnly: mine !== '0',
    recordedBy: source,
    category,
  })

  const queryBits = new URLSearchParams()
  if (status !== 'ALL') queryBits.set('status', status)
  if (query) queryBits.set('q', query)
  if (mine !== mineDefault) queryBits.set('mine', mine)
  if (source !== 'ALL') queryBits.set('source', source)
  if (category !== 'ALL') queryBits.set('category', category)
  const boardHref = (nextBoard: IntegrationBoardId) => {
    const next = new URLSearchParams(queryBits)
    next.set('board', nextBoard)
    return `/learning?${next.toString()}`
  }

  const filterView = listkitFilterBar({
    path: '/learning',
    params,
    spec: LIST_SPEC,
    query: listQuery,
    search: {
      label: LEARNING_LABELS.filterSearch,
      placeholder: LEARNING_LABELS.filterSearchPlaceholder,
    },
    facets: [
      {
        key: 'status',
        label: LEARNING_LABELS.filterStatus,
        display: 'select',
        anyLabel: 'Alle',
        options: Object.entries(LEARNING_STATUS_LABELS).map(([value, label]) => ({ value, label })),
      },
      {
        key: 'source',
        label: LEARNING_LABELS.filterSource,
        display: 'select',
        anyLabel: LEARNING_LABELS.sourceAll,
        options: [
          { value: 'RESIDENT', label: LEARNING_LABELS.sourceResident },
          { value: 'STAFF', label: LEARNING_LABELS.sourceStaff },
        ],
      },
      {
        key: 'category',
        label: LEARNING_LABELS.filterCategory,
        display: 'select',
        anyLabel: 'Alle Bereiche',
        options: Object.entries(LEARNING_CATEGORY_LABELS).map(([value, label]) => ({
          value,
          label,
        })),
      },
      {
        // Whose records: the default follows the viewer's scope, so it is
        // implicit — choosing it again keeps the short URL.
        key: 'mine',
        label: 'Sicht',
        display: 'select',
        implicit: mineDefault,
        options: [
          { value: '1', label: LEARNING_LABELS.filterMine },
          { value: '0', label: LEARNING_LABELS.filterAll },
        ],
      },
    ],
  })

  return (
    <div className="space-y-6">
      <PageHeader title={LEARNING_LABELS.boardTitle} description={LEARNING_LABELS.boardSubtitle} />

      <BoardSwitcher
        label={LEARNING_LABELS.boardSwitcherLabel}
        current={board}
        items={INTEGRATION_BOARD_IDS.map((id) => ({
          id,
          label: boardTitle(id),
          href: boardHref(id),
        }))}
      />

      <FilterBar labels={STAFF_FILTER_LABELS} view={filterView} />

      <div data-guide="evidence">
        <StatStrip>
          <StatCard label="Total" value={stats.total} />
          <StatCard label={LEARNING_LABELS.planned} value={stats.planned} />
          <StatCard label={LEARNING_LABELS.inProgress} value={stats.inProgress} />
          <StatCard label="Abgeschlossen" value={stats.completed} />
          <StatCard label="Selbst eingetragen" value={stats.residentLogged} />
        </StatStrip>
      </div>

      {board !== 'volunteering' && missingGerman.length > 0 && (
        <FoldSection
          title={LEARNING_LABELS.germanMissing}
          hint={LEARNING_LABELS.noGermanHint}
          className="space-y-0"
        >
          <ul className="-mx-4 divide-y divide-ui-border sm:-mx-5">
            {missingGerman.map((person) => (
              <li key={person.id}>
                <SheetLink
                  href={`/residents/${person.id}?tab=integration`}
                  title={residentName(person)}
                  detail={person.placements[0]?.housingUnit.code}
                />
              </li>
            ))}
          </ul>
        </FoldSection>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ui-text">{boardTitle(board)}</h2>
          <p className="text-sm text-ui-muted">{stats.total} Einträge</p>
        </div>
        <IntegrationBoard
          canWrite={hasPermission(staff, 'learning:write')}
          records={records.slice(0, shown)}
          emptyLabel={mine !== '0' ? LEARNING_LABELS.noMine : LEARNING_LABELS.noResults}
          emptyAction={
            hasActiveFilters && records.length === 0 ? (
              <Link
                href={filterView.clearHref ?? '/learning'}
                className="btn-outline min-h-[44px] inline-flex items-center"
              >
                {LEARNING_LABELS.filterReset}
              </Link>
            ) : undefined
          }
        />
        <ShowMore path="/learning" params={params} shown={shown} total={records.length} />
      </section>
    </div>
  )
}
