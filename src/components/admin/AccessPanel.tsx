'use client'

import { useState } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { resetClientAccess } from '@/lib/actions/residents'
import { resetColleagueAccess } from '@/lib/actions/office'
import { ACCESS_LABELS as L } from '@/lib/constants/labels'
import { ClaimLinkButton } from './ClaimLinkButton'

type Person = { userId: string; residentId?: never } | { residentId: string; userId?: never }

/**
 * One person's way in: a personal link while they have none, and «Zugang
 * zurücksetzen» once they do. After a reset the link button takes its place.
 */
export function AccessPanel({
  name,
  claimed,
  mayReset = true,
  ...person
}: Person & {
  name: string
  /** They took their account over and sign in themselves. */
  claimed: boolean
  mayReset?: boolean
}) {
  const [reset, setReset] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!claimed || reset) {
    return (
      <div className="flex flex-col items-end gap-1">
        {reset && (
          <p role="status" className="text-right text-sm text-ui-text">
            {L.resetDone}
          </p>
        )}
        <ClaimLinkButton {...person} name={name} />
      </div>
    )
  }
  if (!mayReset) return null

  async function run() {
    setError(null)
    const failure = person.residentId
      ? await resetClientAccess(person.residentId).then((r) =>
          r.success ? null : (r.error ?? L.failed),
        )
      : await resetColleagueAccess(person.userId!).then((r) => (r.ok ? null : r.error))
    if (failure) setError(failure)
    else setReset(true)
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <ConfirmDialog
        title={L.resetTitle(name)}
        message={L.resetMessage}
        confirmLabel={L.reset}
        variant="danger"
        onConfirm={run}
      >
        <button type="button" className="btn-outline" aria-label={`${L.reset}: ${name}`}>
          {L.reset}
        </button>
      </ConfirmDialog>
      {error && (
        <p role="alert" className="text-right text-sm text-status-error-text">
          {error}
        </p>
      )}
    </div>
  )
}
