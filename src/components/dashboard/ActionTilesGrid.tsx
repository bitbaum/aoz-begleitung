import { useId } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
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
  /** Only its name and count until tapped. */
  folded?: boolean
}

export function ActionTile({
  title,
  count,
  description,
  href,
  urgency,
  items,
  allHref,
  folded = false,
}: ActionTileProps) {
  const headingId = useId()
  const badge = (
    <span
      className={`numeric shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ${URGENCY_BADGE_CLASS[urgency]}`}
    >
      {count}
    </span>
  )
  const rows = (
    <>
      {items.map((item, i) => (
        <SheetLink key={i} href={item.href} title={item.label} detail={item.sublabel} />
      ))}
      {count > DISPLAY_LIMITS.dashboardItems && (
        <Link href={allHref} className="sheet-row min-h-[48px] text-sm font-medium text-action">
          {DASHBOARD_LABELS.showAllPrefix} {count} {DASHBOARD_LABELS.showAllSuffix}
        </Link>
      )}
    </>
  )

  if (folded) {
    return (
      <details className="sheet group">
        <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-4 py-2 sm:px-5 [&::-webkit-details-marker]:hidden">
          <h3 className="min-w-0 flex-1 font-semibold text-ui-text">{title}</h3>
          {badge}
          <ChevronDown
            className="h-5 w-5 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        {rows}
      </details>
    )
  }

  return (
    <section className="sheet" aria-labelledby={headingId}>
      <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-3 sm:px-5">
        <div className="min-w-0">
          {/* A real heading: screen-reader users move through this page by them. */}
          <h3 id={headingId} className="font-semibold text-ui-text">
            <Link
              href={href}
              className="tap-target py-1.5 leading-snug transition-colors hover:text-action"
            >
              {title}
            </Link>
          </h3>
          <p className="-mt-1.5 text-sm text-ui-muted">{description}</p>
        </div>
        <div className="mt-2.5">{badge}</div>
      </div>

      {rows}
    </section>
  )
}
