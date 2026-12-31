/**
 * Card components
 */

import Link from '@/components/ui/Link'
import { getTrendColorClass, type TrendType } from '@/lib/utils'

interface CardProps {
  children: React.ReactNode
  className?: string
}

export function Card({ children, className = '' }: CardProps) {
  return <div className={`card ${className}`}>{children}</div>
}

interface CardLinkProps extends CardProps {
  href: string
}

export function CardLink({ children, href, className = '' }: CardLinkProps) {
  return (
    <Link href={href} className={`card-hover ${className}`}>
      {children}
    </Link>
  )
}

interface StatCardProps {
  label: string
  value: string | number
  subtitle?: string
  trend?: TrendType
  href?: string
}

/**
 * The figures of a list page, on one quiet line above the list. They used to
 * be a grid of big tiles that pushed the work itself off a phone screen; a
 * figure is context for the list, not the page. On a phone four figures stand
 * two by two, so none is cut off.
 */
export function StatStrip({ children }: { children: React.ReactNode }) {
  return (
    <dl className="grid grid-cols-3 gap-y-3 rounded-lg bg-ui-surface py-3 has-[>:nth-child(4)]:grid-cols-2 sm:flex sm:gap-y-0 sm:divide-x sm:divide-ui-border">
      {children}
    </dl>
  )
}

/** One figure in a `StatStrip`. */
export function StatCard({ label, value, subtitle, trend = 'neutral', href }: StatCardProps) {
  const valueColor = trend === 'neutral' ? 'text-ui-text' : getTrendColorClass(trend)
  const figure = (
    <>
      <span className={`block text-xl font-semibold leading-tight tabular-nums ${valueColor}`}>
        {value}
        {subtitle && <span className="ms-1.5 text-sm font-normal text-ui-muted">{subtitle}</span>}
      </span>
    </>
  )
  return (
    <div className="relative flex min-w-0 flex-1 flex-col-reverse justify-end px-4">
      <dt className="text-xs leading-snug text-ui-muted">{label}</dt>
      <dd>
        {href ? (
          <Link
            href={href}
            className="after:absolute after:-inset-y-3 after:inset-x-0 hover:underline"
            aria-label={`${label}: ${value}`}
          >
            {figure}
          </Link>
        ) : (
          figure
        )}
      </dd>
    </div>
  )
}

// =============================================================================
// DetailRow - For key-value display in detail pages
// =============================================================================

interface DetailRowProps {
  label: string
  value: string | React.ReactNode
}

export function DetailRow({ label, value }: DetailRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-ui-muted">{label}</dt>
      <dd className="text-right font-medium text-ui-text">{value}</dd>
    </div>
  )
}
