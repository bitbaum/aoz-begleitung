'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AccessPanel } from '@/components/admin/AccessPanel'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { exitResident, restoreResident } from '@/lib/actions/residents'
import { ACCESS_LABELS as L } from '@/lib/constants/labels'

/** The client's own sign-in and their place in our care, on their file. */
export function ResidentAccessCard({
  residentId,
  name,
  claimed,
  onPhone,
  simulated,
  exited,
  housed,
}: {
  residentId: string
  name: string
  claimed: boolean
  /** No account, but signed in on their phone with the personal code. */
  onPhone: boolean
  simulated: boolean
  exited: boolean
  /** An active placement: it ends first. */
  housed: boolean
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  // After a reset the page reloads as «no access»; the panel stays, because it
  // says so and holds the button for the new link.
  const [panel] = useState((claimed || onPhone) && !simulated)

  async function run(action: typeof exitResident) {
    setError(null)
    const result = await action(residentId)
    if (result.success) router.refresh()
    else setError(result.error ?? L.failed)
  }

  return (
    <section aria-labelledby="client-access" className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="client-access" className="card-header">
            {L.title}
          </h2>
          <p className="text-sm text-ui-muted">
            {simulated ? L.simulated : claimed ? L.claimed : onPhone ? L.onPhone : L.notClaimed}
          </p>
        </div>
        {panel && <AccessPanel residentId={residentId} name={name} claimed />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ui-border pt-4">
        {exited ? (
          <>
            <p className="text-sm text-ui-muted">{L.exited}</p>
            <button type="button" className="btn-outline" onClick={() => run(restoreResident)}>
              {L.restore}
            </button>
          </>
        ) : housed ? (
          <p className="text-sm text-ui-muted">{L.exitBlocked}</p>
        ) : (
          <ConfirmDialog
            title={L.exitTitle(name)}
            message={L.exitMessage}
            confirmLabel={L.exit}
            variant="danger"
            onConfirm={() => run(exitResident)}
          >
            <button type="button" className="btn-outline">
              {L.exit}
            </button>
          </ConfirmDialog>
        )}
      </div>
      {error && (
        <p role="alert" className="alert-error">
          {error}
        </p>
      )}
    </section>
  )
}
