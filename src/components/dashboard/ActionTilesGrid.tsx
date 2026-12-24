import { useId } from 'react'
import Link from 'next/link'
import { SheetLink } from '@/components/ui/Sheet'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { DASHBOARD_LABELS } from '@/lib/constants/labels'
import { URGENCY_BADGE_CLASS, type Urgency } from '@/lib/config/urgency'

// =============================================================================
// ActionTile
// =============================================================================

export interface ActionTileProps {
  title: string
  count: number
  description: string
  href: string
  /**
   * How urgent this pile of work is — never which colour to use. Tiles used to
   * take `'orange' | 'blue' | 'green'` and callers picked one per CATEGORY, so
   * colour identified the topic instead of the urgency and every tile competed
   * with every other. @see lib/config/urgency.ts
   */
  urgency: Urgency
  items: { label: string; sublabel?: string; href: string }[]
  allHref: string
}

export function ActionTile({
  title,
  count,
  description,
  href,
  urgency,
  items,
  allHref,
}: ActionTileProps) {
  const headingId = useId()
  return (
    <section className="sheet" aria-labelledby={headingId}>
      <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-3 sm:px-5">
        <div className="min-w-0">
          {/* A real heading: screen-reader users move through this page by them. */}
          <h3 id={headingId} className="font-semibold text-ui-text">
            <Link href={href} className="tap-target transition-colors hover:text-action">
              {title}
            </Link>
          </h3>
          <p className="-mt-1.5 text-sm text-ui-muted">{description}</p>
        </div>
        <span
          className={`numeric mt-2.5 shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ${URGENCY_BADGE_CLASS[urgency]}`}
        >
          {count}
        </span>
      </div>

      {items.map((item, i) => (
        <SheetLink key={i} href={item.href} title={item.label} detail={item.sublabel} />
      ))}

      {count > DISPLAY_LIMITS.dashboardItems && (
        <Link href={allHref} className="sheet-row min-h-[48px] text-sm font-medium text-action">
          {DASHBOARD_LABELS.showAllPrefix} {count} {DASHBOARD_LABELS.showAllSuffix}
        </Link>
      )}
    </section>
  )
}
