import { Glyph } from '@/components/ui/Glyph'
import {
  db,
  resident as residentTable,
  placement as placementTable,
  householdTask,
  taskCompletion,
  taskAttentionFlag,
  taskRequest,
} from '@/lib/db'
import { eq, and, desc, isNull } from 'drizzle-orm'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { ChoreActions } from '@/components/portal/ChoreActions'
import {
  TASK_CATEGORY_ICONS,
  TASK_STATUS_COLORS,
  TASK_PRIORITY_COLORS,
} from '@/lib/config/household-tasks'
import { formatDate } from '@/lib/utils'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import {
  choreCategoryLabel,
  chorePriorityLabel,
  choreRequestStatusLabel,
  choreStatusLabel,
  choreTypeLabel,
} from '@/lib/i18n/chore-labels'
import { QUERY_LIMITS } from '@/lib/config/thresholds'
import { requireResidentCookie } from '@/lib/portal-auth'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { currentTurnResidentId } from '@/lib/chores/rotation'
import { loadTurnBoard } from '@/lib/chores/board'
import { declinedAsk } from '@/lib/chores/edit'
import { loadChanges } from '@/lib/chores/standing'
import { asTurnReason } from '@/lib/chores/adapt'
import { parseFrequency } from '@/lib/chores/engine'
import {
  changeText,
  dayText,
  describeFrequency,
  roundStatusText,
  roundWhenText,
  splitAtName,
  turnReasonText,
} from '@/lib/i18n/chore-turn-labels'
import { PersonLink } from '@/components/portal/PersonLink'
import { ChoreRoundActions } from '@/components/portal/ChoreRoundActions'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function ChoreDetailPage({ params }: PageProps) {
  const { id } = await params
  const residentCode = await requireResidentCookie('/portal')
  const { t, locale } = await getRequestTranslator()
  const dateTag = LOCALES[locale].intlTag

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    with: {
      placements: {
        where: eq(placementTable.status, 'ACTIVE'),
        limit: 1,
      },
    },
  })

  if (!resident || !resident.placements[0]) {
    redirect('/portal')
  }

  const placement = resident.placements[0]

  // task and roommatePlacements both depend only on placement — fetch in parallel
  const [task, roommatePlacements, totalCompletionCount] = await Promise.all([
    db.query.householdTask.findFirst({
      where: and(
        eq(householdTask.id, id),
        eq(householdTask.housingUnitId, placement.housingUnitId),
        isNull(householdTask.archivedAt),
      ),
      with: {
        createdByResident: { columns: RESIDENT_NAME_SELECT },
        completions: {
          orderBy: [desc(taskCompletion.completedAt)],
          limit: QUERY_LIMITS.choreHistory,
          with: { completedBy: { columns: RESIDENT_NAME_SELECT } },
        },
        attentionFlags: {
          orderBy: [desc(taskAttentionFlag.createdAt)],
          with: { flaggedBy: { columns: RESIDENT_NAME_SELECT } },
        },
        requests: {
          orderBy: [desc(taskRequest.createdAt)],
          with: {
            requestedBy: { columns: RESIDENT_NAME_SELECT },
            requestedResident: { columns: RESIDENT_NAME_SELECT },
          },
        },
      },
    }),
    db.query.placement.findMany({
      where: and(
        eq(placementTable.housingUnitId, placement.housingUnitId),
        eq(placementTable.status, 'ACTIVE'),
      ),
      columns: {},
      with: {
        resident: { columns: RESIDENT_NAME_SELECT },
      },
    }),
    // Whose turn it is counts EVERY completion ever, not the page's
    // truncated history slice — a rota that silently reset every 20
    // completions would put the same person up twice in a row.
    db.$count(taskCompletion, eq(taskCompletion.taskId, id)),
  ])

  if (!task) {
    notFound()
  }

  const [board, changes] = await Promise.all([
    loadTurnBoard(placement.housingUnitId, { taskId: task.id }),
    loadChanges(task.id),
  ])
  const frequency = parseFrequency(task.frequency)
  const openRound = board.rounds.find((r) => r.status === 'OPEN') ?? null
  const pastRounds = board.rounds.filter((r) => r.status !== 'OPEN')
  const myRoundId = openRound && openRound.assigned?.id === resident.id ? openRound.id : null

  const household = roommatePlacements.map((p) => p.resident)
  const people = new Map(household.map((p) => [p.id, p]))
  // The request dropdown asks someone ELSE to take this on.
  const roommates = household.filter((r) => r.id !== resident.id)

  // `text[]` columns type as nullable at the DB level even though the app
  // always writes arrays — normalize once so the render logic stays simple.
  const checklist = task.checklist ?? []
  const turnResidentId = currentTurnResidentId(task.rotationResidentIds ?? [], totalCompletionCount)
  const turnResident = household.find((r) => r.id === turnResidentId)
  const isMyTurn = turnResidentId === resident.id

  const icon = TASK_CATEGORY_ICONS[task.category] || 'clipboard'
  const categoryLabel = choreCategoryLabel(t, task.category)
  const typeLabel = choreTypeLabel(t, task.taskType)
  const statusLabel = choreStatusLabel(t, task.currentStatus)
  const statusColor = TASK_STATUS_COLORS[task.currentStatus] || TASK_STATUS_COLORS.IDLE
  const priorityLabel = chorePriorityLabel(t, task.priority)
  const priorityColor = TASK_PRIORITY_COLORS[task.priority] || TASK_PRIORITY_COLORS.NORMAL

  const activeFlags = task.attentionFlags.filter((f) => !f.isResolved)
  const activeRequests = task.requests.filter(
    (r) => r.status === 'PENDING' || r.status === 'ACCEPTED',
  )
  const declined = task.isCompleted ? null : declinedAsk(task.requests, resident.id)
  // A "Kannst du übernehmen?" the viewer can answer: to them, or to everyone.
  const incoming = task.requests
    .filter(
      (r) =>
        r.status === 'PENDING' &&
        r.requestedBy.id !== resident.id &&
        (r.isBroadcast || r.requestedResident?.id === resident.id),
    )
    .map((r) => ({ id: r.id, from: r.requestedBy, message: r.message }))

  return (
    <div>
      <Link
        href="/portal/chores"
        className="-ms-1 mb-1 inline-flex min-h-[44px] items-center gap-1 pe-2 ps-1 text-sm text-ui-muted hover:text-ui-text"
      >
        <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        {t('chores.title')}
      </Link>

      {/* Header */}
      <div className="card mb-6">
        <div className="flex items-start gap-3 mb-4">
          <span className="icon-container shrink-0" aria-hidden="true">
            <Glyph name={icon} className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <div className="flex items-start justify-between gap-3">
              <h1 className="page-title">{task.title}</h1>
              <Link href={`/portal/chores/${task.id}/edit`} className="btn-soft shrink-0">
                {t('chores.edit')}
              </Link>
            </div>
            <p className="mt-1 text-sm text-ui-muted">
              {categoryLabel} · {typeLabel}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {task.currentStatus !== 'IDLE' && (
                <span className={`chip ${statusColor}`}>{statusLabel}</span>
              )}
              {(task.priority === 'HIGH' || task.priority === 'URGENT') && (
                <span className={`chip ${priorityColor}`}>{priorityLabel}</span>
              )}
            </div>
          </div>
        </div>

        {task.description && (
          <div className="mb-3">
            <h3 className="text-sm font-medium text-ui-muted">{t('chores.description')}</h3>
            <p className="written text-sm text-ui-muted mt-1">{task.description}</p>
          </div>
        )}

        {task.instructions && (
          <div className="mb-3">
            <h3 className="text-sm font-medium text-ui-muted">{t('chores.instructions')}</h3>
            <p className="text-sm text-ui-muted mt-1 whitespace-pre-line">{task.instructions}</p>
          </div>
        )}

        {/* Definition of done. Shown even when empty, because "we never agreed
            what counts" is the actual finding in most chore disputes and
            hiding it makes the gap invisible. */}
        <div className="mb-3">
          <h3 className="text-sm font-medium text-ui-muted">{t('chores.checklist')}</h3>
          {checklist.length === 0 ? (
            <p className="text-sm text-ui-muted mt-1">{t('chores.noChecklist')}</p>
          ) : (
            <>
              <ul className="mt-2 space-y-1">
                {checklist.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-ui-text">
                    <Glyph name="square" className="h-4 w-4 text-ui-muted mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ui-muted mt-2">{t('chores.checklistEditHint')}</p>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-4 text-sm text-ui-muted">
          {frequency ? (
            <span>
              <Glyph name="calendar" /> {t('chores.schedule')}:{' '}
              {describeFrequency(t, frequency, dateTag)}
            </span>
          ) : (
            task.scheduleHuman && (
              <span>
                <Glyph name="calendar" /> {t('chores.schedule')}: {task.scheduleHuman}
              </span>
            )
          )}
          {task.estimatedMinutes && (
            <span>
              <Glyph name="timer" /> ~{task.estimatedMinutes} {t('chores.minutes')}
            </span>
          )}
          {task.createdByResident && (
            <span>
              <Glyph name="person" />{' '}
              <PersonLink person={task.createdByResident} viewerId={resident.id} />
            </span>
          )}
          {task.createdByStaff && (
            <span>
              <Glyph name="person" /> {task.createdByStaff}
            </span>
          )}
        </div>
      </div>

      {/* Whose turn — a default, never a lock. Stated next to the actions so
          the answer to "should I just do it?" is always yes. */}
      {/* A standing task: the open round, whose it is and why. */}
      {frequency && (
        <div className="card mb-6">
          {openRound ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="eyebrow">
                  {openRound.assigned?.id === resident.id ? t('chores.turnYou') : t('chores.turn')}
                </p>
                <span className="text-sm text-ui-muted">
                  {roundWhenText(t, openRound, board.today, dateTag).text}
                </span>
              </div>
              <p className="font-medium text-ui-text mt-1">
                {openRound.assigned ? (
                  <PersonLink person={openRound.assigned} viewerId={resident.id} />
                ) : (
                  t('chores.turnNobody')
                )}
              </p>
              {turnReasonText(t, asTurnReason(openRound.assignReason)) && (
                <p className="text-sm text-ui-muted mt-1">
                  {turnReasonText(t, asTurnReason(openRound.assignReason))}
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-ui-muted">{t('chores.turnNobody')}</p>
          )}
          <p className="text-xs text-ui-muted mt-2">{t('chores.turnHint')}</p>
          <div className="mt-3">
            <ChoreRoundActions taskId={task.id} myRoundId={myRoundId} incoming={incoming} />
          </div>
        </div>
      )}

      {/* A task from before standing rhythms (frequency null) plans no rounds
          until someone sets a rhythm; say so, and offer the one step. */}
      {!frequency && (
        <div className="card mb-6">
          <p className="text-sm text-ui-muted">{t('chores.noRhythmHint')}</p>
          <Link
            href={`/portal/chores/${task.id}/edit`}
            className="btn-primary min-h-[44px] mt-3 inline-flex"
          >
            {t('chores.setRhythm')}
          </Link>
        </div>
      )}

      {/* Asked for help on a task without a rhythm: there is no round to hang
          the answer on, but the question still waits for one. */}
      {!frequency && incoming.length > 0 && (
        <div className="card mb-6">
          <ChoreRoundActions taskId={task.id} myRoundId={null} incoming={incoming} />
        </div>
      )}

      {!frequency && turnResident && (
        <div className="card mb-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow">{isMyTurn ? t('chores.turnYou') : t('chores.turn')}</p>
              <p className="font-medium text-ui-text mt-1">
                <PersonLink person={turnResident} viewerId={resident.id} />
              </p>
            </div>
            {!task.isCompleted && !isMyTurn && (
              <span className="chip-neutral">{t('chores.turnSwap')}</span>
            )}
          </div>
          <p className="text-xs text-ui-muted mt-2">{t('chores.turnHint')}</p>
        </div>
      )}

      {/* Actions */}
      {!task.isCompleted && (
        <div className="mb-6">
          <ChoreActions
            taskId={task.id}
            roommates={roommates}
            checklist={checklist}
            estimatedMinutes={task.estimatedMinutes}
          />
        </div>
      )}

      {/* Completion history */}
      <div className="card mb-6">
        <h2 className="font-semibold text-ui-text mb-3">{t('chores.history')}</h2>
        {task.completions.length === 0 ? (
          <p className="text-sm text-ui-muted">{t('chores.noHistory')}</p>
        ) : (
          <div className="space-y-3">
            {task.completions.map((c) => (
              <div key={c.id} className="flex items-start justify-between tile p-3">
                <div>
                  <p className="text-sm font-medium text-ui-text">
                    <PersonLink person={c.completedBy} viewerId={resident.id} />
                  </p>
                  {/* What was actually ticked. A partial completion stays
                      visibly partial instead of collapsing into "erledigt",
                      which is what lets the next person see what was left. */}
                  {c.completedItems && c.completedItems.length > 0 && (
                    <ul className="mt-1 space-y-0.5">
                      {c.completedItems.map((item) => (
                        <li key={item} className="text-sm text-ui-muted">
                          <Glyph name="check" /> {item}
                        </li>
                      ))}
                    </ul>
                  )}
                  {c.notes && <p className="text-sm text-ui-muted mt-0.5">{c.notes}</p>}
                </div>
                <div className="text-end">
                  <p className="text-sm text-ui-muted">{formatDate(c.completedAt, dateTag)}</p>
                  {c.durationMinutes && (
                    <p className="text-sm text-ui-muted">
                      {c.durationMinutes} {t('chores.minutes')}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {declined ? (
        <p className="alert-warning mb-6 text-sm" role="status">
          {t('chores.askDeclined')}
          {declined.requestedResident ? ` (${residentName(declined.requestedResident)})` : ''}
        </p>
      ) : null}

      {/* Active requests */}
      {activeRequests.length > 0 && (
        <div className="card mb-6">
          <h2 className="font-semibold text-ui-text mb-3">{t('chores.activeRequests')}</h2>
          <div className="space-y-3">
            {activeRequests.map((r) => (
              <div key={r.id} className="tile p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-ui-text">
                    <PersonLink person={r.requestedBy} viewerId={resident.id} /> →{' '}
                    {r.requestedResident ? (
                      <PersonLink person={r.requestedResident} viewerId={resident.id} />
                    ) : (
                      t('chores.askEveryone')
                    )}
                  </p>
                  <span className="chip chip-info">{choreRequestStatusLabel(t, r.status)}</span>
                </div>
                {r.message && <p className="text-sm text-ui-muted mt-1">{r.message}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attention flags */}
      {activeFlags.length > 0 && (
        <div className="card mb-6">
          <h2 className="font-semibold text-ui-text mb-3">{t('chores.attentionFlags')}</h2>
          <div className="space-y-3">
            {activeFlags.map((f) => (
              <div key={f.id} className="p-3 bg-status-warning/10 rounded-lg">
                <p className="text-sm font-medium text-ui-text">
                  <Glyph name="alert" /> <PersonLink person={f.flaggedBy} viewerId={resident.id} />
                </p>
                {f.message && <p className="text-sm text-ui-muted mt-1">{f.message}</p>}
                <p className="text-sm text-ui-muted mt-1">{formatDate(f.createdAt, dateTag)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Past rounds: done by whom, or not done — facts, no verdict. */}
      {frequency && pastRounds.length > 0 && (
        <div className="card mb-6">
          <h2 className="font-semibold text-ui-text mb-3">{t('chores.roundsTitle')}</h2>
          <ul className="space-y-2">
            {pastRounds.map((round) => {
              const holder = round.doneBy ?? round.assigned
              const [before, after] = splitAtName(
                t(round.status === 'DONE' ? 'chores.doneBy' : 'chores.wasOn'),
              )
              return (
                <li key={round.id} className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="text-ui-muted">
                    {dayText(round.windowStart, dateTag)} – {dayText(round.dueDate, dateTag)}
                    {holder && (
                      <>
                        {' · '}
                        {before}
                        <PersonLink person={holder} viewerId={resident.id} />
                        {after}
                      </>
                    )}
                  </span>
                  <span
                    className={`chip ${round.status === 'DONE' ? 'bg-status-success/15 text-status-success-text' : 'chip-neutral'}`}
                  >
                    {roundStatusText(t, round.status)}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Who changed what — the flat's own history of this task. */}
      {changes.length > 0 && (
        <div className="card mb-6">
          <h2 className="font-semibold text-ui-text mb-3">{t('chores.changesTitle')}</h2>
          <ul className="space-y-2">
            {changes.map((change) => {
              const actor = change.actorResidentId ? people.get(change.actorResidentId) : null
              return (
                <li key={change.id} className="text-sm text-ui-muted">
                  <span className="text-ui-text">
                    {actor ? (
                      <PersonLink person={actor} viewerId={resident.id} />
                    ) : change.actorStaffId ? (
                      t('chores.changeBySupport')
                    ) : change.actorResidentId ? null : (
                      t('chores.changeAutomatic')
                    )}
                  </span>{' '}
                  {changeText(t, change.kind, change.details, dateTag)} ·{' '}
                  {formatDate(change.createdAt, dateTag)}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
