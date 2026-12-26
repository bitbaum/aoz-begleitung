import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth'
import { PageHeader } from '@/components/ui/Page'
import { InspectionList } from '@/components/inspections/InspectionList'
import { listAssignedInspections } from '@/lib/housing-ops/queries'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'

export const metadata: Metadata = { title: L.mineTitle }
export const dynamic = 'force-dynamic'

/** The next visits are the work; what is done is only looked up. */
const DONE_SHOWN = 3

/** An inspector's whole product: the visits assigned to them. */
export default async function MyInspectionsPage() {
  const user = await requirePermission('inspections:assigned')
  const rows = await listAssignedInspections(user, user.id)
  // The query is newest first, right for what is done; the next visit leads the open ones.
  const open = rows.filter((row) => row.status === 'SCHEDULED').reverse()
  const done = rows.filter((row) => row.status === 'DONE')

  return (
    <div className="max-w-2xl space-y-8">
      <PageHeader title={L.mineTitle} description={L.mineDesc} />
      {rows.length === 0 ? (
        <p className="alert-info">{L.mineEmpty}</p>
      ) : (
        <>
          <section data-guide="visits" aria-labelledby="mine-open" className="space-y-3">
            <h2 id="mine-open" className="text-lg font-semibold text-ui-text">
              {L.queueScheduled}
            </h2>
            <InspectionList rows={open} showInspector={false} showStatus={false} />
          </section>
          <section aria-labelledby="mine-done" className="space-y-3">
            <h2 id="mine-done" className="text-lg font-semibold text-ui-text">
              {L.queueDone}
            </h2>
            <InspectionList
              rows={done.slice(0, DONE_SHOWN)}
              showInspector={false}
              showStatus={false}
            />
            {done.length > DONE_SHOWN && (
              <details>
                <summary className="btn-ghost cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  {L.doneMore(done.length - DONE_SHOWN)}
                </summary>
                <InspectionList
                  rows={done.slice(DONE_SHOWN)}
                  showInspector={false}
                  showStatus={false}
                />
              </details>
            )}
          </section>
        </>
      )}
    </div>
  )
}
