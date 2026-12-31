import { PendingButton } from '@/components/ui/PendingButton'
import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth'
import { loadChoices } from '@/lib/choices/load'
import { accessStates } from '@/lib/auth/claim-invites'
import { ClaimLinkButton } from '@/components/admin/ClaimLinkButton'
import { viewerWorld } from '@/lib/simulation/world'
import { FoldSection } from '@/components/ui/FoldSection'
import { PageHeader } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { InspectionList } from '@/components/inspections/InspectionList'
import { InspectorAccountForm } from '@/components/inspections/InspectorAccountForm'
import { NewInspectionForm } from '@/components/inspections/NewInspectionForm'
import { createInspection } from '@/lib/actions/inspections'
import { listInspectionQueue, listPeriodicDue } from '@/lib/housing-ops/queries'
import { listInspectors } from '@/lib/housing-ops/inspector-accounts'
import { INSPECTION_KIND_LABELS } from '@/lib/config/inspections'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

/** Due checks the page opens with; the rest is one tap away. */
const DUE_SHOWN = 6

/**
 * The housing manager's inspection desk: what needs a date, what is booked,
 * what came back, which periodic checks fall due — and the inspectors.
 */
export default async function InspectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>
}) {
  const user = await requirePermission('inspections:manage')
  const now = new Date()
  const params = await searchParams
  const page = { limit: shownRows(params) }

  // Queues, due list, inspectors and the unit picker all keep to the viewer's world.
  const [toSchedule, scheduled, done, due, inspectors, homes] = await Promise.all([
    listInspectionQueue(user, ['TO_SCHEDULE'], page),
    listInspectionQueue(user, ['SCHEDULED'], page),
    listInspectionQueue(user, ['DONE'], { limit: 20 }),
    listPeriodicDue(user, now, page),
    listInspectors(user),
    loadChoices(user, 'homes:open'),
  ])

  const accessOf = await accessStates(
    'staff',
    inspectors.map((inspector) => inspector.id),
  )

  return (
    <div className="space-y-8">
      <PageHeader title={L.pageTitle} description={L.pageDesc} />

      <section data-guide="inspections" aria-labelledby="to-schedule" className="space-y-3">
        <h2 id="to-schedule" className="text-lg font-semibold text-ui-text">
          {L.queueToSchedule} <span className="numeric text-ui-muted">{toSchedule.total}</span>
        </h2>
        <InspectionList rows={toSchedule.rows} showStatus={false} />
      </section>

      <section aria-labelledby="scheduled" className="space-y-3">
        <h2 id="scheduled" className="text-lg font-semibold text-ui-text">
          {L.queueScheduled} <span className="numeric text-ui-muted">{scheduled.total}</span>
        </h2>
        <InspectionList rows={scheduled.rows} showStatus={false} />
      </section>

      <section aria-labelledby="due" className="space-y-3">
        <h2 id="due" className="text-lg font-semibold text-ui-text">
          {L.dueTitle} <span className="numeric text-ui-muted">{due.total}</span>
        </h2>
        <p className="text-sm text-ui-muted">{L.dueDesc}</p>
        {due.total === 0 ? (
          <p className="text-sm text-ui-muted">{L.dueEmpty}</p>
        ) : (
          <>
            <DueList rows={due.rows.slice(0, DUE_SHOWN)} />
            {due.rows.length > DUE_SHOWN && (
              <FoldSection title={L.dueMore(due.total - DUE_SHOWN)}>
                <DueList rows={due.rows.slice(DUE_SHOWN)} />
              </FoldSection>
            )}
          </>
        )}
      </section>

      <ShowMore
        path="/inspections"
        params={params}
        shown={page.limit}
        total={Math.max(toSchedule.total, scheduled.total, due.total)}
      />

      <section aria-labelledby="new-inspection" className="card space-y-4 p-4">
        <h2 id="new-inspection" className="text-lg font-semibold text-ui-text">
          {L.newTitle}
        </h2>
        <NewInspectionForm homes={homes} />
      </section>

      {done.total > 0 && (
        <FoldSection title={L.queueDone} hint={L.doneHint}>
          <InspectionList rows={done.rows} showStatus={false} />
        </FoldSection>
      )}

      <section aria-labelledby="inspectors" className="card space-y-4 p-4">
        <h2 id="inspectors" className="text-lg font-semibold text-ui-text">
          {L.inspectorsTitle}
        </h2>
        <p className="text-sm text-ui-muted">{L.inspectorsDesc}</p>
        {inspectors.length === 0 ? (
          <p className="text-sm text-ui-muted">{L.inspectorNone}</p>
        ) : (
          <ul className="divide-y divide-ui-border">
            {inspectors.map((inspector) => (
              <li
                key={inspector.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2"
              >
                <span className="font-medium text-ui-text">{inspector.name}</span>
                {!viewerWorld(user) && !accessOf(inspector.id).claimed && (
                  <ClaimLinkButton userId={inspector.id} name={inspector.name} />
                )}
              </li>
            ))}
          </ul>
        )}
        <InspectorAccountForm />
      </section>
    </div>
  )
}

function DueList({ rows }: { rows: Awaited<ReturnType<typeof listPeriodicDue>>['rows'] }) {
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li
          key={`${row.housingUnitId}-${row.kind}`}
          className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-medium text-ui-text">
              {INSPECTION_KIND_LABELS[row.kind]} · {row.unit.code}
            </p>
            <p className="text-sm text-ui-muted">
              {row.unit.address} · {L.dueLast}{' '}
              {row.lastDoneAt ? formatDate(row.lastDoneAt) : L.dueNever}
              {' · '}
              {row.overdue ? L.dueOverdue : `${L.dueOn} ${row.dueAt ? formatDate(row.dueAt) : ''}`}
            </p>
          </div>
          <form action={createInspection}>
            <input type="hidden" name="housingUnitId" value={row.housingUnitId} />
            <input type="hidden" name="kind" value={row.kind} />
            <PendingButton className="btn-outline min-h-[44px] w-full sm:w-auto">
              {L.createForDue}
            </PendingButton>
          </form>
        </li>
      ))}
    </ul>
  )
}
