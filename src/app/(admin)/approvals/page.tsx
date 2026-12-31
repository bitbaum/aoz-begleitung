import type { Metadata } from 'next'

import { PageHeader } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { ReviewFactForm } from '@/components/admin/ReviewFactForm'
import { ownSeats } from '@/lib/client-facts/access'
import { CLIENT_FACT_KINDS, mayReadFact } from '@/lib/client-facts/policy'
import { pendingFactQueue } from '@/lib/client-facts/queue'
import { expiringQueue } from '@/lib/client-facts/renewals'
import { requirePermission } from '@/lib/auth'
import { hasAllDomainReach } from '@/lib/auth/role-policy'
import { CLIENT_FACT_LABELS as L } from '@/lib/constants/labels'
import { formatDate } from '@/lib/utils'
// Both queries keep the viewer in their own world (`world` / second argument).
import type { WorldViewer } from '@/lib/simulation/world'
import { residentName } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: L.queueTitle }
export const dynamic = 'force-dynamic'

/**
 * Freigaben — client-entered facts nobody has looked at yet.
 *
 * `clientFacts:read` says only that this person has a page. The queue holds what
 * they may review (`pendingFactQueue`); what is running out is shown for the
 * clients they accompany, and only the kinds they may read: a Jobcoach finds
 * permits here, never an insurance, never a client who is not theirs.
 */
export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>
}) {
  const viewer = await requirePermission('clientFacts:read')

  const seats = ownSeats(viewer.role)

  const params = await searchParams
  const limit = shownRows(params)
  const [items, renewals] = await Promise.all([
    pendingFactQueue(
      { userId: viewer.id, scope: viewer.scope, ownDomains: seats },
      viewer satisfies WorldViewer,
      { limit },
    ),
    // The same rules as on the home, so the two never disagree: only kinds
    // they may read (a Jobcoach sees permits, never an insurance), and only
    // their own clients unless they reach everybody.
    expiringQueue(new Date(), viewer, {
      kinds: CLIENT_FACT_KINDS.filter((kind) =>
        mayReadFact(kind, { scope: viewer.scope, seatsForClient: seats }),
      ),
      clientsOf: hasAllDomainReach(viewer) ? undefined : viewer.id,
      page: { limit },
    }),
  ])
  const shown = Math.max(items.rows.length, renewals.rows.length)

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={L.queueTitle} description={L.queueSubtitle} />

      {/*
        Renewals first: an insurance that lapses costs the person their cover,
        which outranks reading an entry somebody typed last week. This is the
        surface that carries it, because STAFF_EMAIL_RECIPIENTS is unset on the
        live box and staff hold no accounts — a mailed reminder reaches nobody.
      */}
      {renewals.total > 0 && (
        <section className="card border-status-warning/30">
          <h2 className="font-semibold text-ui-text">
            {L.renewalsTitle} <span className="numeric text-ui-muted">{renewals.total}</span>
          </h2>
          <p className="mt-1 text-xs text-ui-muted">{L.renewalsHint}</p>
          <ul className="mt-3 space-y-2">
            {renewals.rows.map((fact) => (
              <li
                key={`${fact.kind}-${fact.id}`}
                className="flex flex-wrap items-baseline justify-between gap-2 border-t border-ui-border pt-2"
              >
                <div>
                  <span className="font-medium text-ui-text">{residentName(fact.resident)}</span>{' '}
                  <span className="text-xs text-ui-muted">
                    {L.kinds[fact.kind]}
                    {fact.kind === 'PERMIT'
                      ? ` · ${L.permitTypes[fact.label]}`
                      : ` · ${fact.label}`}
                  </span>
                </div>
                <span
                  className={`numeric text-xs ${
                    fact.daysLeft < 0 ? 'text-status-error-text' : 'text-status-warning-text'
                  }`}
                >
                  {fact.daysLeft < 0
                    ? L.renewal.expired(Math.abs(fact.daysLeft))
                    : L.renewal.due(fact.daysLeft)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-ui-muted">{L.confirmMeaning}</p>

      {items.total === 0 ? (
        <div className="card">
          <p data-guide="approvals" className="text-ui-text">
            {L.queueEmpty}
          </p>
          <p className="mt-1 text-sm text-ui-muted">{L.queueEmptyHint}</p>
        </div>
      ) : (
        <ul data-guide="approvals" className="space-y-3">
          {items.rows.map((item) => (
            <li key={`${item.kind}-${item.id}`} data-guide="approval" className="card">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="eyebrow">{L.kinds[item.kind]}</p>
                  <p className="font-medium text-ui-text">{residentName(item.resident)}</p>
                </div>
                <p className="numeric text-xs text-ui-muted">{formatDate(item.createdAt)}</p>
              </div>

              <p className="mt-2 text-sm text-ui-text">{item.summary}</p>
              {item.validUntil && (
                <p className="numeric mt-1 text-xs text-ui-muted">
                  {L.fields.validUntil}: {formatDate(item.validUntil)}
                </p>
              )}

              <ReviewFactForm id={item.id} kind={item.kind} />
            </li>
          ))}
        </ul>
      )}
      <ShowMore
        path="/approvals"
        params={params}
        shown={shown}
        total={Math.max(items.total, renewals.total)}
      />
    </div>
  )
}
