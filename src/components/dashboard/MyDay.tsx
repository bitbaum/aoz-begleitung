import { SheetLink } from '@/components/ui/Sheet'
import { DASHBOARD_LABELS } from '@/lib/constants/labels'

export interface MyDayEntry {
  id: string
  /** Written on the server, in Zurich time. */
  at: string
  label: string
  detail: string
  href: string
}

const SHOWN = 4

/** The viewer's own next appointments, first thing on their home. */
export function MyDay({ entries }: { entries: readonly MyDayEntry[] }) {
  if (entries.length === 0) return null
  const row = (entry: MyDayEntry) => (
    <SheetLink
      key={entry.id}
      href={entry.href}
      title={entry.label}
      detail={entry.detail}
      trailing={<span className="numeric text-sm text-ui-text">{entry.at}</span>}
    />
  )
  const more = entries.slice(SHOWN)
  return (
    <section aria-labelledby="my-day">
      <h2 id="my-day" className="mb-3 text-lg font-semibold text-ui-text">
        {DASHBOARD_LABELS.sectionMyDay}
      </h2>
      <div className="sheet">
        {entries.slice(0, SHOWN).map(row)}
        {more.length > 0 && (
          <details>
            <summary className="btn-ghost m-1 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              {DASHBOARD_LABELS.myDayMore(more.length)}
            </summary>
            <div className="divide-y divide-ui-border/70 border-t border-ui-border/70">
              {more.map(row)}
            </div>
          </details>
        )}
      </div>
    </section>
  )
}
