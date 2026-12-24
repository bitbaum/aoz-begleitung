import { NAV_BADGE_LABELS } from '@/lib/constants/labels'

/** The mark itself; the caller says what it counts. */
export function NavCount({ count, label }: { count: number; label?: string }) {
  return (
    <span
      className="ms-auto inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-action px-1.5 text-2xs font-semibold text-on-action"
      aria-label={label}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

/**
 * The count beside Eingang. Renders nothing at zero or when the count could
 * not be computed — an empty badge, or a "0", is a mark people learn to stop
 * reading, and then it is not there on the day it says 4.
 */
export function NavBadge({ count }: { count?: number | null }) {
  if (!count) return null
  return <NavCount count={count} label={NAV_BADGE_LABELS.waiting(count)} />
}
