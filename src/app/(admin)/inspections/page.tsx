import type { Metadata } from 'next'
import { and, asc, ne } from 'drizzle-orm'
import { db, housingUnit, placementSpot } from '@/lib/db'
import { requirePermission } from '@/lib/auth'
import { accessStates } from '@/lib/auth/claim-invites'
import { ClaimLinkButton } from '@/components/admin/ClaimLinkButton'
import { unitIdInWorld, unitWorldFilter, viewerWorld } from '@/lib/simulation/world'
import { FoldSection } from '@/components/ui/FoldSection'
import { PageHeader } from '@/components/ui/Page'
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
export default async function InspectionsPage() {
  const user = await requirePermission('inspections:manage')
  const now = new Date()

  // Queues, due list, inspectors and the unit picker all keep to the viewer's world.
  const [toSchedule, scheduled, done, due, inspectors, units, spots] = await Promise.all([
    listInspectionQueue(user, ['TO_SCHEDULE']),
    listInspectionQueue(user, ['SCHEDULED']),
    listInspectionQueue(user, ['DONE'], 20),
    listPeriodicDue(user, now),
    listInspectors(user),
    db.query.housingUnit.findMany({
      where: and(ne(housingUnit.status, 'CLOSED'), unitWorldFilter(user)),
      columns: { id: true, code: true, address: true },
      orderBy: [asc(housingUnit.code)],
    }),
    // Rooms and spots, for the optional room of a new inspection.
    db
      .select({
        id: placementSpot.id,
        housingUnitId: placementSpot.housingUnitId,
        code: placementSpot.code,
        label: placementSpot.label,
      })
      .from(placementSpot)
      .where(unitIdInWorld(user, placementSpot.housingUnitId))
      .orderBy(asc(placementSpot.code)),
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
          {L.queueToSchedule} <span className="numeric text-ui-muted">{toSchedule.length}</span>
        </h2>
        <InspectionList rows={toSchedule} showStatus={false} />
      </section>

      <section aria-labelledby="scheduled" className="space-y-3">
        <h2 id="scheduled" className="text-lg font-semibold text-ui-text">
          {L.queueScheduled} <span className="numeric text-ui-muted">{scheduled.length}</span>
        </h2>
        <InspectionList rows={scheduled} showStatus={false} />
      </section>

      <section aria-labelledby="due" className="space-y-3">
        <h2 id="due" className="text-lg font-semibold text-ui-text">
          {L.dueTitle} <span className="numeric text-ui-muted">{due.length}</span>
        </h2>
        <p className="text-sm text-ui-muted">{L.dueDesc}</p>
        {due.length === 0 ? (
          <p className="text-sm text-ui-muted">{L.dueEmpty}</p>
        ) : (
          <>
            <DueList rows={due.slice(0, DUE_SHOWN)} />
            {due.length > DUE_SHOWN && (
              <FoldSection title={L.dueMore(due.length - DUE_SHOWN)}>
                <DueList rows={due.slice(DUE_SHOWN)} />
              </FoldSection>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="new-inspection" className="card space-y-4 p-4">
        <h2 id="new-inspection" className="text-lg font-semibold text-ui-text">
          {L.newTitle}
        </h2>
        <NewInspectionForm
          units={units.map((unit) => ({
            ...unit,
            spots: spots
              .filter((spot) => spot.housingUnitId === unit.id)
              .map((spot) => ({
                id: spot.id,
                label: spot.label ? `${spot.code} · ${spot.label}` : spot.code,
              })),
          }))}
        />
      </section>

      {done.length > 0 && (
        <FoldSection title={L.queueDone} hint={L.doneHint}>
          <InspectionList rows={done} showStatus={false} />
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

function DueList({ rows }: { rows: Awaited<ReturnType<typeof listPeriodicDue>> }) {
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
            <button type="submit" className="btn-outline min-h-[44px] w-full sm:w-auto">
              {L.createForDue}
            </button>
          </form>
        </li>
      ))}
    </ul>
  )
}
