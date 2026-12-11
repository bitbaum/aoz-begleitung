import type { Metadata } from 'next'
import Link from 'next/link'
import { StatCard } from '@/components/ui/Card'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, ListShell, PageHeader, PageShell } from '@/components/ui/Page'
import {
  ACTIVITY_CATEGORY_ICONS,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_COST_BADGES,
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

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label={ACTIVITIES_ADMIN_LABELS.statTotal} value={total} />
        <StatCard
          label={ACTIVITIES_ADMIN_LABELS.statLive}
          value={published}
          trend={published > 0 ? 'good' : undefined}
        />
        <StatCard label={ACTIVITIES_ADMIN_LABELS.statDrafts} value={drafts} />
        <StatCard label={ACTIVITIES_ADMIN_LABELS.statHighlighted} value={highlighted} />
      </div>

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

      {activities.length === 0 ? (
        <EmptyState
          title={ACTIVITIES_ADMIN_LABELS.emptyTitle}
          action={
            canWrite ? (
              <ButtonLink href="/activities/new" variant="outline">
                {ACTIVITIES_ADMIN_LABELS.emptyAction}
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <ListShell>
          <div className="divide-y divide-ui-border">
            {activities.map((activity) => {
              const Icon = ACTIVITY_CATEGORY_ICONS[activity.category]
              return (
                <div key={activity.id} className="px-4 py-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Icon className="h-4 w-4 text-brand-primary" />
                        <Link
                          href={`/activities/${activity.id}/edit`}
                          className="font-semibold text-ui-text hover:text-brand-primary"
                        >
                          {activity.title}
                        </Link>
                        <span className={`badge ${ACTIVITY_STATUS_BADGES[activity.status]}`}>
                          {ACTIVITY_STATUS_LABELS[activity.status]}
                        </span>
                        {activity.highlight ? (
                          <span className="badge badge-info">
                            {ACTIVITIES_ADMIN_LABELS.portalBadge}
                          </span>
                        ) : null}
                        {/* S4: a client found it; publishing it is the approval. */}
                        {activity.suggestedByResidentId && activity.status === 'DRAFT' ? (
                          <span className="badge badge-pending">Vorschlag einer Klient*in</span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-ui-muted">
                        {activity.description}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs text-ui-muted">
                        <span>{ACTIVITY_CATEGORY_LABELS[activity.category]}</span>
                        <span className={`badge ${ACTIVITY_COST_BADGES[activity.cost]}`}>
                          {ACTIVITY_COST_LABELS[activity.cost]}
                        </span>
                        {activity.location ? <span>{activity.location}</span> : null}
                        {activity.schedule ? <span>{activity.schedule}</span> : null}
                      </div>
                    </div>
                    <ButtonLink href={`/activities/${activity.id}/edit`} variant="outline">
                      {ACTIVITIES_ADMIN_LABELS.edit}
                    </ButtonLink>
                  </div>
                </div>
              )
            })}
          </div>
        </ListShell>
      )}
    </PageShell>
  )
}
