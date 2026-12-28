import { BRAND } from '@/lib/config/brand'
import type { Metadata } from 'next'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import {
  ACTIVITY_CATEGORY_ICONS,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_COST_LABELS,
  ACTIVITY_STATUS_BADGES,
  ACTIVITY_STATUS_LABELS,
  type ActivityStatus,
} from '@/lib/config/activities'
import { countActivities, listActivities } from '@/lib/data/activities'
import { ACTIVITIES_ADMIN_LABELS } from '@/lib/constants'
import { requirePermission } from '@/lib/auth'
import { BoardSwitcher } from '@/components/ui/BoardSwitcher'
import { ACTIVITIES_TAB_ID, catalogueTabs } from '@/lib/config/catalogue'
import { OPPORTUNITIES_ADMIN_LABELS } from '@/lib/constants/labels/opportunities'
import { hasPermission } from '@/lib/auth/role-policy'
import { SheetLink } from '@/components/ui/Sheet'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'

export const metadata: Metadata = { title: ACTIVITIES_ADMIN_LABELS.pageTitle }
export const dynamic = 'force-dynamic'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const LIST_SPEC = urlSpec([{ key: 'status', options: Object.keys(ACTIVITY_STATUS_LABELS) }])

export default async function ActivitiesAdminPage({ searchParams }: Props) {
  const viewer = await requirePermission('activities:read')
  // Betreuung reads the catalogue but may not add to it; a button that ends at
  // /kein-zugriff is worse than no button.
  const canWrite = hasPermission(viewer, 'activities:write')
  const params = await searchParams
  const listQuery = parseListQuery(params, LIST_SPEC)
  const statusFilter = chosen(listQuery, 'status') as ActivityStatus | undefined

  const [total, published, drafts, highlighted, activities] = await Promise.all([
    countActivities(),
    countActivities({ status: 'PUBLISHED' }),
    countActivities({ status: 'DRAFT' }),
    countActivities({ highlightedPublished: true }),
    listActivities({ status: statusFilter }),
  ])

  return (
    <PageShell>
      <PageHeader
        title={ACTIVITIES_ADMIN_LABELS.pageTitle}
        description={ACTIVITIES_ADMIN_LABELS.pageDescription}
        actions={
          <>
            {/* Where offers come from: the sources behind «Mehr entdecken». */}
            <ButtonLink href="/activities/sources" variant="outline">
              Freizeit-Quellen
            </ButtonLink>
            {canWrite ? (
              <ButtonLink href="/activities/new">{ACTIVITIES_ADMIN_LABELS.newAction}</ButtonLink>
            ) : null}
          </>
        }
      />

      {/* The same tabs as the listings page: one catalogue of places a person
          can go, whichever page of it this is. @see config/catalogue.ts */}
      <BoardSwitcher
        label={OPPORTUNITIES_ADMIN_LABELS.boardSwitcherLabel}
        current={ACTIVITIES_TAB_ID}
        items={catalogueTabs({
          boardHref: (board) => `/opportunities?board=${board}`,
          canReadListings: hasPermission(viewer, 'opportunities:read'),
          canReadActivities: true,
        })}
      />

      {total > 0 ? (
        <StatStrip>
          <StatCard label={ACTIVITIES_ADMIN_LABELS.statTotal} value={total} />
          <StatCard
            label={ACTIVITIES_ADMIN_LABELS.statLive}
            value={published}
            trend={published > 0 ? 'good' : undefined}
          />
          <StatCard label={ACTIVITIES_ADMIN_LABELS.statDrafts} value={drafts} />
          <StatCard label={ACTIVITIES_ADMIN_LABELS.statHighlighted} value={highlighted} />
        </StatStrip>
      ) : null}

      {total > 0 ? (
        <FilterBar
          labels={STAFF_FILTER_LABELS}
          result={`${STAFF_FILTER_LABELS.results}: ${activities.length}`}
          view={listkitFilterBar({
            path: '/activities',
            params,
            spec: LIST_SPEC,
            query: listQuery,
            facets: [
              {
                key: 'status',
                label: 'Status',
                anyLabel: ACTIVITIES_ADMIN_LABELS.all,
                options: Object.entries(ACTIVITY_STATUS_LABELS).map(([value, label]) => ({
                  value,
                  label,
                })),
              },
            ],
          })}
        />
      ) : null}

      {activities.length === 0 ? (
        <EmptyState
          title={
            total > 0 ? STAFF_FILTER_LABELS.results + ': 0' : ACTIVITIES_ADMIN_LABELS.emptyTitle
          }
          action={
            canWrite ? (
              <ButtonLink href="/activities/new" variant="outline">
                {ACTIVITIES_ADMIN_LABELS.emptyAction}
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <div className="sheet">
          {activities.map((activity) => {
            const Icon = ACTIVITY_CATEGORY_ICONS[activity.category]
            // S4: a client found it; publishing it is the approval.
            const suggested = activity.suggestedByResidentId && activity.status === 'DRAFT'
            return (
              <SheetLink
                key={activity.id}
                href={`/activities/${activity.id}/edit`}
                leading={<Icon className="h-5 w-5 shrink-0 text-action" aria-hidden="true" />}
                title={activity.title}
                detail={[
                  ACTIVITY_CATEGORY_LABELS[activity.category],
                  ACTIVITY_COST_LABELS[activity.cost],
                  activity.location,
                  activity.schedule,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={
                  suggested ? (
                    <span className="badge badge-pending">{`Vorschlag einer ${BRAND.clientTerm}`}</span>
                  ) : activity.status !== 'PUBLISHED' ? (
                    <span className={`badge ${ACTIVITY_STATUS_BADGES[activity.status]}`}>
                      {ACTIVITY_STATUS_LABELS[activity.status]}
                    </span>
                  ) : activity.highlight ? (
                    <span className="badge badge-info">{ACTIVITIES_ADMIN_LABELS.portalBadge}</span>
                  ) : undefined
                }
              />
            )
          })}
        </div>
      )}
    </PageShell>
  )
}
