'use client'

import { Glyph } from '@/components/ui/Glyph'
import Link from 'next/link'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import { roundWhenText } from '@/lib/i18n/chore-turn-labels'
import { buildDashboardReportLabels, buildPendingChoresLabels } from '@/lib/i18n/portal-surfaces'

interface PendingChore {
  id: string
  title: string
  currentStatus: string
  /** The viewer's own open round on this task. */
  turn?: { windowStart: string; dueDate: string; today: string }
}

interface PortalPendingChoresProps {
  chores: PendingChore[]
}

export function PortalPendingChores({ chores }: PortalPendingChoresProps) {
  const t = useT()
  const locale = useLocale()
  const pending = buildPendingChoresLabels(t)
  const dashboard = buildDashboardReportLabels(t)

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-ui-text">{pending.title}</h2>
        <Link
          href="/portal/chores"
          className="inline-flex items-center min-h-[44px] px-1 text-sm text-action hover:underline"
        >
          {dashboard.showAll}
        </Link>
      </div>
      <div className="space-y-3">
        {chores.slice(0, DISPLAY_LIMITS.dashboardItems).map((task) => {
          const when = task.turn
            ? roundWhenText(t, task.turn, task.turn.today, locale.intlTag)
            : null
          return (
            <Link
              key={task.id}
              href={`/portal/chores/${task.id}`}
              className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                task.turn && !when?.overdue
                  ? 'bg-action/8 hover:bg-action/10'
                  : 'bg-status-warning/10 hover:bg-status-warning/15'
              }`}
            >
              <span className="text-xl" aria-hidden="true">
                <Glyph name={task.turn ? 'brush' : 'alert'} className="h-5 w-5" />
              </span>
              <div>
                <p className="font-medium text-ui-text text-sm">{task.title}</p>
                <p className="text-sm text-ui-muted">
                  {when
                    ? `${t('chores.turnYouAre')} · ${when.text}`
                    : task.currentStatus === 'NEEDS_ATTENTION'
                      ? t('chores.status.NEEDS_ATTENTION')
                      : pending.requestOpen}
                </p>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
