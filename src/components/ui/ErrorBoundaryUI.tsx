'use client'

import Link from '@/components/ui/Link'
import { UI_LABELS } from '@/lib/constants'

interface ErrorBoundaryUIProps {
  /** The heading. Defaults to the staff side's words. */
  title?: string
  description?: string
  retryLabel?: string
  onRetry: () => void
  backHref?: string
  backLabel?: string
}

export function ErrorBoundaryUI({
  title = UI_LABELS.errorTitle,
  description,
  retryLabel = UI_LABELS.errorRetry,
  onRetry,
  backHref = '/',
  backLabel = UI_LABELS.errorToDashboard,
}: ErrorBoundaryUIProps) {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="max-w-md p-8 bg-ui-surface tile text-center">
        <div className="w-12 h-12 bg-ui-subtle text-status-error-text rounded-md ring-1 ring-status-error/25 flex items-center justify-center mx-auto mb-4">
          <span className="text-status-error-text text-xl">!</span>
        </div>
        <h2 className={`text-lg font-semibold text-ui-text ${description ? 'mb-2' : 'mb-6'}`}>
          {title}
        </h2>
        {description ? <p className="text-ui-muted mb-6 text-sm">{description}</p> : null}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button onClick={onRetry} className="btn-primary">
            {retryLabel}
          </button>
          <Link href={backHref} className="btn-ghost">
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  )
}
