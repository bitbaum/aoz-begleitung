import Link from '@/components/ui/Link'
import { ChevronRight } from 'lucide-react'
import clsx from 'clsx'

/**
 * A row on a `.sheet` that leads somewhere — the shape of every list in the
 * product, staff and client side: what it is, one line about it, what state it
 * is in, and a chevron that promises another page.
 */
export function SheetLink({
  href,
  title,
  detail,
  leading,
  trailing,
  className,
  guide,
}: {
  href: string
  title: React.ReactNode
  detail?: React.ReactNode
  /** Avatar or icon. */
  leading?: React.ReactNode
  /** A state chip or a figure. */
  trailing?: React.ReactNode
  className?: string
  /** Its name in the walkthrough (`lib/simulation/guides.ts`). */
  guide?: string
}) {
  return (
    <Link href={href} data-guide={guide} className={clsx('sheet-row', className)}>
      {leading}
      {/* A state chip sits under the text on a phone, so the name keeps the
          full width, and at the end of the row from `sm` up. */}
      <span className="flex min-w-0 flex-1 flex-col items-start gap-x-3 gap-y-1.5 sm:flex-row sm:items-center">
        <span className="w-full min-w-0 flex-1">
          <span className="block font-medium leading-snug text-ui-text">{title}</span>{' '}
          {detail ? (
            <span className="block text-sm leading-snug text-ui-muted">{detail}</span>
          ) : null}
        </span>
        {trailing}
      </span>
      <ChevronRight
        className="h-4 w-4 shrink-0 text-ui-border-strong rtl:rotate-180"
        aria-hidden="true"
      />
    </Link>
  )
}
