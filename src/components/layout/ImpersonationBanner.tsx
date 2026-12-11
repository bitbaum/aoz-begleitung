'use client'

import { useState } from 'react'
import { IMPERSONATION_LABELS } from '@/lib/auth/impersonation'
import { endView } from '@/lib/auth/impersonation-client'

interface ImpersonationBannerProps {
  /** Whose view this is. Named, never a bare code. */
  viewingAsName: string
  /** Their care domain, so the banner says WHY the screen looks like this. */
  roleLabel: string
}

/**
 * The one piece of chrome a borrowed session must never be without.
 *
 * Rendered above everything, in the warning register rather than the brand
 * one: brand red marks the action that matters on a screen, and this is not an
 * action — it is a standing statement that what you are reading is not yours.
 *
 * It says three things because leaving any of them out has a failure mode:
 * WHOSE view (or you misattribute what you see), that it is read-only (or you
 * press a button and read the refusal as a bug), and the way out (or you go
 * looking for a logout and end the session entirely).
 */
export function ImpersonationBanner({ viewingAsName, roleLabel }: ImpersonationBannerProps) {
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function exit() {
    setLeaving(true)
    setError(null)
    const failure = await endView()
    if (failure) {
      setError(failure)
      setLeaving(false)
      return
    }
    // Full reload, not router.push: every server component on the page was
    // rendered for the borrowed identity, and a client-side navigation would
    // leave that cache in place — showing a colleague's data under your own
    // name, which is the exact confusion this banner exists to prevent.
    window.location.assign('/')
  }

  return (
    // Phone: a bar fixed to the BOTTOM — within thumb reach, and clear of the
    // fixed top bar that would otherwise cover it (the layout adds a spacer).
    // From md up it is the usual strip above the header.
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-[45] flex flex-col gap-2 border-t border-status-warning bg-ui-surface px-4 py-3 text-sm shadow-lg md:static md:z-auto md:flex-row md:items-center md:justify-between md:border-b md:border-t-0 md:bg-status-warning/15 md:py-2 md:shadow-none md:px-6"
    >
      <p className="text-ui-text">
        <span className="eyebrow mr-2">{IMPERSONATION_LABELS.bannerPrefix}</span>
        <strong className="font-semibold">{viewingAsName}</strong>
        <span className="text-ui-muted"> · {roleLabel}</span>
        <span className="block text-xs text-ui-muted md:ml-2 md:inline md:text-sm">
          {IMPERSONATION_LABELS.readOnly}
        </span>
      </p>
      {error && (
        <p className="text-xs text-status-error-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={exit}
        disabled={leaving}
        className="btn-outline min-h-[44px] w-full md:w-auto"
      >
        {IMPERSONATION_LABELS.exit}
      </button>
    </div>
  )
}
