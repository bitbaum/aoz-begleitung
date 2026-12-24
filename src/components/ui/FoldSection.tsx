'use client'

import { ChevronDown } from 'lucide-react'
import clsx from 'clsx'

/**
 * One part of a long form or page: its name, one line about it, and the rest a
 * tap away. The fields stay in the document while folded, so they are still
 * submitted, and a field the browser finds missing opens its own section.
 */
export function FoldSection({
  title,
  hint,
  defaultOpen = false,
  children,
  className,
}: {
  title: string
  hint?: React.ReactNode
  defaultOpen?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <details
      className="group card p-0"
      open={defaultOpen || undefined}
      onInvalidCapture={(event) => {
        event.currentTarget.open = true
      }}
    >
      <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug text-ui-text">{title}</h2>
          {hint ? <span className="block text-sm leading-snug text-ui-muted">{hint}</span> : null}
        </span>
        <ChevronDown
          className="h-5 w-5 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className={clsx('px-4 pb-5 pt-1 sm:px-5', className ?? 'space-y-4')}>{children}</div>
    </details>
  )
}
