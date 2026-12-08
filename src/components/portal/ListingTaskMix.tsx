import type { Translator } from '@/lib/i18n'
import { taskMixShareLabel, taskMixTaskLabel } from '@/lib/i18n/opportunity-labels'
import { readTaskMix, taskMixEntries } from '@/lib/config/task-mix'

function shareClass(share: string): string {
  return share === 'NOT_INCLUDED'
    ? 'text-ui-muted'
    : share === 'MAIN'
      ? 'font-semibold text-ui-text'
      : 'text-ui-text'
}

/**
 * What a shift consists of, read before saying yes.
 *
 * Nothing stated → an explicit "not stated yet, ask first", never silence: a
 * card with no task list reads as "nothing unusual", which is exactly the
 * assumption that sent a client to a "Begleitung" trial that was mostly food
 * service. Tasks marked "not part of the work" are listed too, because that is
 * often the line a person decides on. Three words — main task, also part of
 * it, not part of it — and, when the listing has one, a typical day in the
 * listing's own words. @see lib/config/task-mix.ts
 */
export function ListingTaskMix({
  t,
  taskMix,
  typicalDay,
}: {
  t: Translator
  taskMix: unknown
  typicalDay?: string | null
}) {
  const entries = taskMixEntries(readTaskMix(taskMix))
  const sameShare = entries.length > 1 && entries.every((e) => e.share === entries[0].share)

  return (
    <div className="mt-3 rounded-lg border border-ui-border p-3">
      <p className="eyebrow">{t('opportunities.taskMixTitle')}</p>
      {entries.length === 0 ? (
        <p className="mt-1 text-sm text-ui-muted">{t('opportunities.taskMixUnknown')}</p>
      ) : sameShare ? (
        // Eight rows of "Auch dabei" say one thing eight times: say it once.
        <p className="mt-1 text-sm text-ui-text">
          <span className={shareClass(entries[0].share)}>
            {taskMixShareLabel(t, entries[0].share)}
          </span>
          : {entries.map(({ task }) => taskMixTaskLabel(t, task)).join(', ')}
        </p>
      ) : (
        // The share stays on one line beside the task: a long task name wraps
        // in its own column instead of pushing "Auch dabei" onto two lines.
        <dl className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          {entries.map(({ task, share }) => (
            <div key={task} className="flex items-baseline justify-between gap-3">
              <dt
                className={`min-w-0 ${share === 'NOT_INCLUDED' ? 'text-ui-muted' : 'text-ui-text'}`}
              >
                {taskMixTaskLabel(t, task)}
              </dt>
              <dd className={`shrink-0 whitespace-nowrap ${shareClass(share)}`}>
                {taskMixShareLabel(t, share)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {typicalDay ? (
        <div className="mt-3 border-t border-ui-border pt-2">
          <p className="eyebrow">{t('board.typicalDay')}</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ui-text">
            {typicalDay}
          </p>
        </div>
      ) : null}
    </div>
  )
}
