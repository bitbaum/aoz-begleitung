import { STAFF_INTL, STAFF_LANGUAGE } from '@/lib/config/staff-language'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { notFound } from 'next/navigation'
import { and, eq, isNull } from 'drizzle-orm'
import { db, householdTask, placement, resident } from '@/lib/db'
import { requirePermission } from '@/lib/auth'
import { unitIdInWorld } from '@/lib/simulation/world'
import { PageHeader } from '@/components/ui/Page'
import { EditChoreForm } from '@/components/chores/EditChoreForm'
import { StaffChorePauseForm } from '@/components/housing/StaffChorePauseForm'
import { CHORE_LABELS } from '@/lib/config/household-tasks'
import { createTranslator } from '@/lib/i18n'
import { asTurnReason, DEFAULT_GRACE_DAYS } from '@/lib/chores/adapt'
import { loadTurnBoard } from '@/lib/chores/board'
import { loadChanges } from '@/lib/chores/standing'
import { parseFrequency } from '@/lib/chores/engine'
import {
  changeText,
  dayText,
  describeFrequency,
  roundStatusText,
  roundWhenText,
  turnReasonText,
} from '@/lib/i18n/chore-turn-labels'
import { unitLabel, UNIT_NAME_SELECT } from '@/lib/utils/unit-name'
import { residentName } from '@/lib/utils/resident-name'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: CHORE_LABELS.pages.detail }
export const dynamic = 'force-dynamic'

/** Staff read German; the same sentences the flat reads, from the `de` dictionary. */
const de = createTranslator(STAFF_LANGUAGE)

/**
 * One household task, for staff: whose turn it is and why, past rounds (done
 * or not), who changed what, and the same edit the flat can make. Names link
 * to the resident page, the flat to the unit page.
 */
export default async function StaffChorePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requirePermission('housing:read')
  const task = await db.query.householdTask.findFirst({
    where: and(
      eq(householdTask.id, id),
      isNull(householdTask.archivedAt),
      unitIdInWorld(user, householdTask.housingUnitId),
    ),
    with: { housingUnit: { columns: { id: true, ...UNIT_NAME_SELECT } } },
  })
  if (!task) notFound()

  const [board, changes, members] = await Promise.all([
    loadTurnBoard(task.housingUnitId, { taskId: task.id }),
    loadChanges(task.id),
    db
      .select({ id: resident.id, code: resident.code, displayName: resident.displayName })
      .from(placement)
      .innerJoin(resident, eq(placement.residentId, resident.id))
      .where(and(eq(placement.housingUnitId, task.housingUnitId), eq(placement.status, 'ACTIVE'))),
  ])
  const people = new Map(members.map((m) => [m.id, m]))
  const frequency = parseFrequency(task.frequency)
  const open = board.rounds.find((r) => r.status === 'OPEN') ?? null
  const past = board.rounds.filter((r) => r.status !== 'OPEN')
  const tag = STAFF_INTL

  const personLink = (p: { id: string; code: string; displayName: string | null }) => (
    <Link href={`/residents/${p.id}`} className="text-action hover:underline">
      {residentName(p)}
    </Link>
  )

  return (
    <div className="space-y-6">
      <PageHeader title={task.title} backHref="/chores" />

      <div className="card space-y-2">
        <p className="text-sm text-ui-muted">
          {CHORE_LABELS.admin.colUnit}:{' '}
          <Link href={`/housing/${task.housingUnit.id}`} className="text-action hover:underline">
            {unitLabel(task.housingUnit)}
          </Link>
        </p>
        <p className="text-sm text-ui-muted">
          {de('chores.schedule')}:{' '}
          {frequency ? describeFrequency(de, frequency, tag) : (task.scheduleHuman ?? '—')}
        </p>
        {!frequency && (
          // A task from before standing rhythms: no rounds until a rhythm is set.
          <p className="text-sm text-ui-muted">
            {de('chores.noRhythmHint')}{' '}
            <a href="#rhythmus" className="text-action hover:underline">
              {de('chores.setRhythm')}
            </a>
          </p>
        )}
        {open && (
          <div className="pt-2">
            <p className="font-medium text-ui-text">
              {open.assigned ? personLink(open.assigned) : de('chores.turnNobody')} ·{' '}
              <span className="text-ui-muted">
                {roundWhenText(de, open, board.today, tag).text}
              </span>
            </p>
            {turnReasonText(de, asTurnReason(open.assignReason)) && (
              <p className="text-sm text-ui-muted">
                {turnReasonText(de, asTurnReason(open.assignReason))}
              </p>
            )}
          </div>
        )}
      </div>

      {past.length > 0 && (
        <div className="card">
          <h2 className="font-semibold text-ui-text mb-3">{de('chores.roundsTitle')}</h2>
          <ul className="space-y-1 text-sm">
            {past.map((round) => {
              const holder = round.doneBy ?? round.assigned
              return (
                <li key={round.id} className="flex flex-wrap justify-between gap-2">
                  <span className="text-ui-muted">
                    {dayText(round.windowStart, tag)} – {dayText(round.dueDate, tag)}
                    {holder && <> · {personLink(holder)}</>}
                  </span>
                  <span className="chip-neutral">{roundStatusText(de, round.status)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {changes.length > 0 && (
        <div className="card">
          <h2 className="font-semibold text-ui-text mb-3">{de('chores.changesTitle')}</h2>
          <ul className="space-y-1 text-sm text-ui-muted">
            {changes.map((change) => {
              const actor = change.actorResidentId ? people.get(change.actorResidentId) : null
              return (
                <li key={change.id}>
                  {actor
                    ? personLink(actor)
                    : change.actorStaffId
                      ? de('chores.changeBySupport')
                      : de('chores.changeAutomatic')}{' '}
                  {changeText(de, change.kind, change.details, tag)} ·{' '}
                  {formatDate(change.createdAt)}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="card">
        <h2 className="font-semibold text-ui-text">{de('chores.pauseTitle')}</h2>
        <p className="text-sm text-ui-muted mt-1 mb-3">{de('chores.pauseHint')}</p>
        {board.pauses.length > 0 && (
          <ul className="mb-3 space-y-1 text-sm text-ui-muted">
            {board.pauses.map((pause) => (
              <li key={pause.id}>
                {personLink(pause.person)} · {dayText(pause.startsOn, tag)} –{' '}
                {dayText(pause.endsOn, tag)}
              </li>
            ))}
          </ul>
        )}
        <StaffChorePauseForm residents={members} today={board.today} />
      </div>

      <div id="rhythmus">
        <EditChoreForm
          task={{
            id: task.id,
            title: task.title,
            description: task.description,
            instructions: task.instructions,
            checklist: task.checklist ?? [],
            category: task.category,
            priority: task.priority,
            estimatedMinutes: task.estimatedMinutes,
            frequency,
            excludedResidentIds: task.excludedResidentIds ?? [],
            graceDays: task.graceDays,
          }}
          flatmates={members}
          endpoint={`/api/chores/${task.id}`}
          doneHref={`/chores/${task.id}`}
          archivedHref="/chores"
          today={board.today}
          defaultGraceDays={DEFAULT_GRACE_DAYS}
        />
      </div>
    </div>
  )
}
