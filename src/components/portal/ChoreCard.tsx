'use client'

import Link from 'next/link'
import {
  TASK_CATEGORY_ICONS,
  TASK_STATUS_COLORS,
  TASK_PRIORITY_COLORS,
} from '@/lib/config/household-tasks'
import { formatDate } from '@/lib/utils'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import { choreStatusLabel } from '@/lib/i18n/chore-labels'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'
import { PersonLink } from './PersonLink'

interface ChoreCardProps {
  task: {
    id: string
    title: string
    category: string
    currentStatus: string
    priority: string
    isCompleted: boolean
    taskType: string
    completions: Array<{
      completedAt: string
      completedBy: NamedResident & { id?: string }
    }>
    attentionFlags: Array<{ id: string }>
    requests: Array<{ id: string }>
  }
  onQuickComplete: (taskId: string) => void
  isCompleting: boolean
  /** Whose portal this is — names link to profiles relative to them. */
  viewerId?: string
}

export function ChoreCard({ task, onQuickComplete, isCompleting, viewerId }: ChoreCardProps) {
  const t = useT()
  const locale = useLocale()
  const icon = TASK_CATEGORY_ICONS[task.category] || '📋'
  const statusColor = TASK_STATUS_COLORS[task.currentStatus] || TASK_STATUS_COLORS.IDLE
  const statusLabel = choreStatusLabel(t, task.currentStatus)
  const lastCompletion = task.completions[0]
  const needsDecision =
    task.currentStatus === 'NEEDS_ATTENTION' || task.currentStatus === 'REQUESTED'

  return (
    <div className="card flex items-start gap-3 p-4">
      {/* Icon + Content. Only the title row is the link to the task, so the
          name below can link to the person who did it. */}
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <span className="text-2xl shrink-0" aria-hidden="true">
          {icon}
        </span>
        <div className="flex-1 min-w-0">
          <Link href={`/portal/chores/${task.id}`} className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-ui-text truncate hover:underline">{task.title}</h3>
            {task.currentStatus !== 'IDLE' && (
              <span className={`chip ${statusColor}`}>{statusLabel}</span>
            )}
            {task.priority === 'HIGH' || task.priority === 'URGENT' ? (
              <span className={`chip ${TASK_PRIORITY_COLORS[task.priority]}`}>
                {task.priority === 'URGENT' ? '!' : '↑'}
              </span>
            ) : null}
          </Link>
          <p className="text-sm text-ui-muted mt-0.5">
            {t('chores.lastCompleted')}:{' '}
            {lastCompletion ? (
              <>
                {formatDate(lastCompletion.completedAt, locale.intlTag)} {t('chores.by')}{' '}
                {viewerId && lastCompletion.completedBy.id ? (
                  <PersonLink
                    person={{ ...lastCompletion.completedBy, id: lastCompletion.completedBy.id }}
                    viewerId={viewerId}
                    className="text-ui-text hover:underline"
                  />
                ) : (
                  residentName(lastCompletion.completedBy)
                )}
              </>
            ) : (
              t('chores.never')
            )}
          </p>
          {needsDecision && (
            <p className="text-xs text-status-warning-text mt-1">{t('chores.openTaskHint')}</p>
          )}
        </div>
      </div>

      {/* Quick complete button */}
      {!task.isCompleted &&
        (needsDecision ? (
          <Link
            href={`/portal/chores/${task.id}`}
            className="min-h-[44px] px-3 py-2 bg-status-warning/10 text-status-warning-text hover:bg-status-warning/15 rounded-lg text-sm font-medium transition-colors flex items-center"
            title={t('chores.openTaskAction')}
          >
            {t('chores.details')}
          </Link>
        ) : (
          <button
            onClick={() => onQuickComplete(task.id)}
            disabled={isCompleting}
            className="min-h-[44px] px-3 py-2 bg-status-success/10 text-status-success-text hover:bg-status-success/15 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 shrink-0"
            title={t('chores.markDoneDirectly')}
          >
            {isCompleting ? '...' : t('chores.done')}
          </button>
        ))}
    </div>
  )
}
