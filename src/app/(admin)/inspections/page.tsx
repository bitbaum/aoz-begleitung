import type { Metadata } from 'next'
import { and, asc, ne } from 'drizzle-orm'
import { db, housingUnit } from '@/lib/db'
import { requirePermission } from '@/lib/auth'
import { unitWorldFilter } from '@/lib/simulation/world'
import { PageHeader } from '@/components/ui/Page'
import { InspectionList } from '@/components/inspections/InspectionList'
import { InspectorAccountForm } from '@/components/inspections/InspectorAccountForm'
import { createInspection } from '@/lib/actions/inspections'
import { listInspectionQueue, listPeriodicDue } from '@/lib/housing-ops/queries'
import { listInspectors } from '@/lib/housing-ops/inspector-accounts'
import { INSPECTION_KINDS, INSPECTION_KIND_LABELS } from '@/lib/config/inspections'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

/**
 * The housing manager's inspection desk: what needs a date, what is booked,
 * what came back, which periodic checks fall due — and the inspectors.
 */
export default async function InspectionsPage() {
  const user = await requirePermission('inspections:manage')
  const now = new Date()

  // Queues, due list, inspectors and the unit picker all keep to the viewer's world.
  const [toSchedule, scheduled, done, due, inspectors, units] = await Promise.all([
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
  ])

  return (
    <div className="space-y-8">
      <PageHeader title={L.pageTitle} description={L.pageDesc} />

      <section aria-labelledby="to-schedule" className="space-y-3">
        <h2 id="to-schedule" className="text-lg font-semibold text-ui-text">
          {L.queueToSchedule} <span className="numeric text-ui-muted">{toSchedule.length}</span>
        </h2>
        <InspectionList rows={toSchedule} />
      </section>

      <section aria-labelledby="scheduled" className="space-y-3">
        <h2 id="scheduled" className="text-lg font-semibold text-ui-text">
          {L.queueScheduled} <span className="numeric text-ui-muted">{scheduled.length}</span>
        </h2>
        <InspectionList rows={scheduled} />
      </section>

      <section aria-labelledby="due" className="space-y-3">
        <h2 id="due" className="text-lg font-semibold text-ui-text">
          {L.dueTitle} <span className="numeric text-ui-muted">{due.length}</span>
        </h2>
        <p className="text-sm text-ui-muted">{L.dueDesc}</p>
        {due.length === 0 ? (
          <p className="text-sm text-ui-muted">{L.dueEmpty}</p>
        ) : (
          <ul className="space-y-2">
            {due.map((row) => (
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
                    {row.overdue
                      ? L.dueOverdue
                      : `${L.dueOn} ${row.dueAt ? formatDate(row.dueAt) : ''}`}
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
        )}
      </section>

      <section aria-labelledby="new-inspection" className="card space-y-4 p-4">
        <h2 id="new-inspection" className="text-lg font-semibold text-ui-text">
          {L.newTitle}
        </h2>
        <form
          action={createInspection}
          className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end"
        >
          <div>
            <label htmlFor="new-unit" className="label">
              {L.newUnit}
            </label>
            <select id="new-unit" name="housingUnitId" className="input" required defaultValue="">
              <option value="" disabled>
                {L.schedulePick}
              </option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.code} · {unit.address}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-kind" className="label">
              {L.newKind}
            </label>
            <select id="new-kind" name="kind" className="input" defaultValue="PERIODIC_GENERAL">
              {INSPECTION_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {INSPECTION_KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-primary min-h-[44px]">
            {L.newSubmit}
          </button>
        </form>
      </section>

      <section aria-labelledby="done" className="space-y-3">
        <h2 id="done" className="text-lg font-semibold text-ui-text">
          {L.queueDone}
        </h2>
        <InspectionList rows={done} />
      </section>

      <section aria-labelledby="inspectors" className="card space-y-4 p-4">
        <h2 id="inspectors" className="text-lg font-semibold text-ui-text">
          {L.inspectorsTitle}
        </h2>
        <p className="text-sm text-ui-muted">{L.inspectorsDesc}</p>
        {inspectors.length === 0 ? (
          <p className="text-sm text-ui-muted">{L.inspectorNone}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {inspectors.map((inspector) => (
              <li key={inspector.id} className="badge">
                {inspector.name}
              </li>
            ))}
          </ul>
        )}
        <InspectorAccountForm />
      </section>
    </div>
  )
}
