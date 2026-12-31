import Link from '@/components/ui/Link'
import type { ReactNode } from 'react'
import { URGENCY_VALUE_CLASS, type Urgency } from '@/lib/config/urgency'

// =============================================================================
// QuickStat
// =============================================================================

export interface QuickStatProps {
  label: string
  value: number
  total?: number
  suffix?: string
  subtext?: string
  href: string
  /**
   * What this number MEANS, not what colour to paint it. Callers used to pass
   * `'blue'` or `'orange'`, which is how a plain count of free beds ended up
   * tinted like a warning. @see lib/config/urgency.ts
   */
  urgency: Urgency
  icon: ReactNode
}

export function QuickStat({
  label,
  value,
  total,
  suffix,
  subtext,
  href,
  urgency,
  icon,
}: QuickStatProps) {
  return (
    <Link href={href} className="sheet-row">
      <span className="text-ui-muted">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ui-text">{label}</span>{' '}
        {subtext && <span className="block text-xs text-ui-muted">{subtext}</span>}
        {total !== undefined && total > 0 && (
          <span className="meter mt-1.5 block h-1">
            <span
              className="meter-fill block bg-ui-border-strong"
              style={{ width: `${Math.min(100, (value / total) * 100)}%` }}
            />
          </span>
        )}
      </span>
      <span className={`whitespace-nowrap ${URGENCY_VALUE_CLASS[urgency]}`}>
        <span className="numeric text-lg font-semibold">{value}</span>
        {/* A literal space: two inline spans with only CSS between them read
            as one word to screen readers and copy-paste. */}
        {suffix && (
          <>
            {' '}
            <span className="text-xs font-medium">{suffix.trim()}</span>
          </>
        )}
      </span>
    </Link>
  )
}
