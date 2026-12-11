import Link from 'next/link'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import {
  dayText,
  fill,
  roundWhenText,
  splitAtName,
  turnReasonText,
} from '@/lib/i18n/chore-turn-labels'
import { asTurnReason } from '@/lib/chores/adapt'
import type { NamedResident } from '@/lib/utils/resident-name'
import { PersonLink } from './PersonLink'

type Person = NamedResident & { id: string }

export interface BoardRound {
  id: string
  taskId: string
  taskTitle: string
  windowStart: string
  dueDate: string
  status: string
  assignReason: unknown
  assigned: Person | null
}

export interface BoardPause {
  id: string
  person: Person
  endsOn: string
}

/**
 * "Wer ist dran" — each standing task's open round, the person on it (a link),
 * the days, and WHY it is them. Below: rounds that were not done, as facts,
 * and who is away. Never a ranking: nobody is compared with anybody here; the
 * reason names one person's own situation only.
 */
export async function ChoreTurnsBoard({
  rounds,
  pauses,
  today,
  viewerId,
}: {
  rounds: BoardRound[]
  pauses: BoardPause[]
  today: string
  viewerId: string
}) {
  const { t, locale } = await getRequestTranslator()
  const tag = LOCALES[locale].intlTag
  const open = rounds
    .filter((r) => r.status === 'OPEN')
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0))
  const missed = rounds.filter((r) => r.status === 'MISSED')
  if (open.length === 0 && missed.length === 0 && pauses.length === 0) return null

  return (
    <section className="card mb-6" aria-labelledby="turns-title">
      <h2 id="turns-title" className="text-lg font-semibold text-ui-text mb-3">
        {t('chores.turnsTitle')}
      </h2>

      {open.length > 0 && (
        <ul className="space-y-3">
          {open.map((round) => {
            const when = roundWhenText(t, round, today, tag)
            const mine = round.assigned?.id === viewerId
            const [before, after] = splitAtName(t('chores.turnIsOn'))
            const why = turnReasonText(t, asTurnReason(round.assignReason))
            return (
              <li
                key={round.id}
                className={`p-3 rounded-lg ${mine ? 'bg-brand-primary/8 border border-brand-primary/30' : 'bg-ui-subtle'}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={`/portal/chores/${round.taskId}`}
                    className="font-semibold text-ui-text hover:underline"
                  >
                    {round.taskTitle}
                  </Link>
                  <span
                    className={`text-sm ${when.overdue ? 'text-status-warning-text font-medium' : 'text-ui-muted'}`}
                  >
                    {when.text}
                  </span>
                </div>
                <p className="text-sm text-ui-text mt-1">
                  {mine ? (
                    <span className="font-medium">{t('chores.turnYouAre')}</span>
                  ) : round.assigned ? (
                    <>
                      {before}
                      <PersonLink person={round.assigned} viewerId={viewerId} />
                      {after}
                    </>
                  ) : (
                    t('chores.turnNobody')
                  )}
                </p>
                {why && <p className="text-xs text-ui-muted mt-1">{why}</p>}
              </li>
            )
          })}
        </ul>
      )}

      {open.length > 0 && <p className="text-xs text-ui-muted mt-3">{t('chores.whyFair')}</p>}

      {missed.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-medium text-ui-muted mb-2">{t('chores.missedTitle')}</h3>
          <ul className="space-y-1">
            {missed.map((round) => {
              const [before, after] = splitAtName(t('chores.wasOn'))
              return (
                <li key={round.id} className="text-sm text-ui-muted">
                  <Link href={`/portal/chores/${round.taskId}`} className="hover:underline">
                    {round.taskTitle}
                  </Link>{' '}
                  · {dayText(round.windowStart, tag)} – {dayText(round.dueDate, tag)}
                  {round.assigned && (
                    <>
                      {' · '}
                      {before}
                      <PersonLink person={round.assigned} viewerId={viewerId} />
                      {after}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {pauses.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-medium text-ui-muted mb-2">{t('chores.pauseTitle')}</h3>
          <ul className="space-y-1">
            {pauses.map((pause) => (
              <li key={pause.id} className="text-sm text-ui-muted">
                <PersonLink person={pause.person} viewerId={viewerId} />{' '}
                {fill(t('chores.pausedUntil'), dayText(pause.endsOn, tag))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
