'use client'

import type { ResidentReport } from '@/lib/reports/resident-reports'
import { useT } from '@/lib/i18n/LocaleProvider'
import { buildDashboardReportLabels } from '@/lib/i18n/portal-surfaces'

/**
 * One reported item, as the resident who filed it sees it.
 *
 * Shared by the dashboard preview and the full reports page so the two cannot
 * drift: the same report must not look answered in one place and open in the
 * other, and the staff answer must appear wherever the report does.
 */
export function ResidentReportItem({
  report,
  truncate = false,
}: {
  report: ResidentReport
  /** The dashboard clamps long text to a few lines; the full page shows all of it. */
  truncate?: boolean
}) {
  const t = useT()
  const L = buildDashboardReportLabels(t)
  const badge = (
    <span className={`badge ${report.isDone ? 'badge-active' : 'badge-pending'}`}>
      {report.isDeclined
        ? t('dashboard.reportDeclined')
        : report.isDone
          ? L.reportResolved
          : `${L.open} · ${L.inProgress}`}
    </span>
  )

  return (
    <div data-guide="report-state" className="p-3 bg-ui-subtle rounded-lg">
      <p className="font-medium text-ui-text text-sm">{report.title}</p>
      {/* The dashboard clamps to two lines with CSS, not by slicing characters:
          a character cut left a half-word and a third line on a phone, and
          the badge beside it squeezed the text into a narrow column. The badge
          now has its own line, so the text gets the card's full width. */}
      <p
        className={`written text-sm text-ui-muted mt-1 whitespace-pre-line ${truncate ? 'line-clamp-2' : ''}`}
      >
        {report.description}
      </p>
      {/* The full page adds the sentence; the dashboard's badge says the same. */}
      {!truncate && !report.isDone && (
        <p className="text-sm text-ui-muted mt-1">{L.reportPending}</p>
      )}
      <div className="mt-2">{badge}</div>

      {report.answer && (
        <div className="mt-3 border-t border-ui-border pt-3">
          <p className="eyebrow">{L.reportAnswer}</p>
          <p
            className={`text-sm text-ui-text mt-1 whitespace-pre-line ${truncate ? 'line-clamp-3' : ''}`}
          >
            {report.answer}
          </p>
        </div>
      )}
    </div>
  )
}
