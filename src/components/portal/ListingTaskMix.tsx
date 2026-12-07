import type { Translator } from '@/lib/i18n'
import { taskMixShareLabel, taskMixTaskLabel } from '@/lib/i18n/opportunity-labels'
import { readTaskMix, taskMixEntries } from '@/lib/config/task-mix'

/**
 * What a shift consists of, read before saying yes.
 *
 * Nothing stated → an explicit "not stated yet, ask first", never silence: a
 * card with no task list reads as "nothing unusual", which is exactly the
 * assumption that sent a client to a "Begleitung" trial that was mostly food
 * service. Tasks marked "not part of the work" are listed too, because that is
 * often the line a person decides on. @see lib/config/task-mix.ts
 */
export function ListingTaskMix({ t, taskMix }: { t: Translator; taskMix: unknown }) {
  const entries = taskMixEntries(readTaskMix(taskMix))

  return (
    <div className="mt-3 rounded-lg border border-ui-border p-3">
      <p className="eyebrow">{t('opportunities.taskMixTitle')}</p>
      {entries.length === 0 ? (
        <p className="mt-1 text-sm text-ui-muted">{t('opportunities.taskMixUnknown')}</p>
      ) : (
        <dl className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          {entries.map(({ task, share }) => (
            <div key={task} className="flex justify-between gap-3">
              <dt className={share === 'NONE' ? 'text-ui-muted' : 'text-ui-text'}>
                {taskMixTaskLabel(t, task)}
              </dt>
              <dd className={share === 'NONE' ? 'text-ui-muted' : 'font-medium text-ui-text'}>
                {taskMixShareLabel(t, share)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
