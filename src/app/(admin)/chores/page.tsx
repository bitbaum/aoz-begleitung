import { STAFF_INTL, STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { SheetLink } from '@/components/ui/Sheet'
import { FoldSection } from '@/components/ui/FoldSection'
import type { Metadata } from 'next'
import {
  db,
  choreOccurrence,
  householdTask,
  taskCompletion,
  housingUnit,
  placement,
  resident,
} from '@/lib/db'
import { and, asc, count, eq, inArray, isNull, lt, or, sql, type SQL } from 'drizzle-orm'
import Link from '@/components/ui/Link'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/Page'
import { requirePermission } from '@/lib/auth'
import { totalRows } from '@/lib/inbox/queue'
import { unitIdInWorld, unitWorldFilter } from '@/lib/simulation/world'

export const metadata: Metadata = { title: 'Haushaltsaufgaben' }
import { CHORE_LABELS } from '@/lib/config/household-tasks'
import { createTranslator } from '@/lib/i18n'
import { roundWhenText } from '@/lib/i18n/chore-turn-labels'
import { zurichDay } from '@/lib/chores/adapt'
import { residentName } from '@/lib/utils/resident-name'

const de = createTranslator(STAFF_LANGUAGE)

const C = CHORE_LABELS.admin

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function AdminChoresPage({ searchParams }: Props) {
  const params = await searchParams
  const shown = shownRows(params)
  const user = await requirePermission('housing:read')
  // Overall stats — only the viewer's world's flats count.
  const taskInWorld = unitIdInWorld(user, householdTask.housingUnitId)
  const today = zurichDay(new Date())
  const openInWorld = and(
    eq(choreOccurrence.status, 'OPEN'),
    isNull(householdTask.archivedAt),
    unitIdInWorld(user, choreOccurrence.housingUnitId),
  )
  const [activeTasks, [overdue], attentionTasks, totalCompletions] = await Promise.all([
    db.$count(householdTask, and(taskInWorld, eq(householdTask.isCompleted, false))),
    db
      .select({ n: count() })
      .from(choreOccurrence)
      .innerJoin(householdTask, eq(choreOccurrence.taskId, householdTask.id))
      .where(and(openInWorld, lt(choreOccurrence.dueDate, today))),
    db.$count(householdTask, and(taskInWorld, eq(householdTask.currentStatus, 'NEEDS_ATTENTION'))),
    db.$count(
      taskCompletion,
      inArray(
        taskCompletion.taskId,
        db.select({ id: householdTask.id }).from(householdTask).where(taskInWorld),
      ),
    ),
  ])

  // Homes where somebody lives or something is to be done.
  const tasksOf = (extra?: SQL) =>
    db
      .select({ n: count() })
      .from(householdTask)
      .where(and(eq(householdTask.housingUnitId, housingUnit.id), extra))
  const livingIn = db
    .select({ n: count() })
    .from(placement)
    .where(and(eq(placement.housingUnitId, housingUnit.id), eq(placement.status, 'ACTIVE')))
  const homes = await db
    .select({
      total: totalRows,
      id: housingUnit.id,
      code: housingUnit.code,
      address: housingUnit.address,
      activeTasks: sql<number>`(${tasksOf(eq(householdTask.isCompleted, false))})`.mapWith(Number),
      attentionTasks:
        sql<number>`(${tasksOf(eq(householdTask.currentStatus, 'NEEDS_ATTENTION'))})`.mapWith(
          Number,
        ),
      residents: sql<number>`(${livingIn})`.mapWith(Number),
    })
    .from(housingUnit)
    .where(
      and(
        inArray(housingUnit.status, ['AVAILABLE', 'FULL']),
        unitWorldFilter(user),
        or(
          inArray(
            housingUnit.id,
            db.select({ id: householdTask.housingUnitId }).from(householdTask),
          ),
          inArray(
            housingUnit.id,
            db
              .select({ id: placement.housingUnitId })
              .from(placement)
              .where(eq(placement.status, 'ACTIVE')),
          ),
        ),
      ),
    )
    .orderBy(asc(housingUnit.code))
    .limit(shown)
  const homesTotal = homes[0]?.total ?? 0

  // Every open round in the viewer's world: whose turn, in which flat. The
  // rounds are brought up to date by the daily cron and whenever a flat looks.
  const openRounds = await db
    .select({
      total: totalRows,
      id: choreOccurrence.id,
      taskId: choreOccurrence.taskId,
      windowStart: choreOccurrence.windowStart,
      dueDate: choreOccurrence.dueDate,
      title: householdTask.title,
      unitId: housingUnit.id,
      unitCode: housingUnit.code,
      residentId: resident.id,
      residentCode: resident.code,
      residentDisplayName: resident.displayName,
    })
    .from(choreOccurrence)
    .innerJoin(householdTask, eq(choreOccurrence.taskId, householdTask.id))
    .innerJoin(housingUnit, eq(choreOccurrence.housingUnitId, housingUnit.id))
    .leftJoin(resident, eq(choreOccurrence.assignedResidentId, resident.id))
    .where(openInWorld)
    .orderBy(asc(choreOccurrence.dueDate))
    .limit(shown)

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={C.pageTitle}
          actions={
            <Link href="/chores/new" className="btn-primary">
              {CHORE_LABELS.actions.create}
            </Link>
          }
        />
      </div>

      {/* Stats */}
      <div className="mb-6">
        <StatStrip>
          <StatCard label={CHORE_LABELS.statActive} value={activeTasks} />
          <StatCard
            label={CHORE_LABELS.statOverdue}
            value={overdue.n}
            trend={overdue.n > 0 ? 'warning' : 'good'}
          />
          <StatCard
            label={CHORE_LABELS.statNeedsAttention}
            value={attentionTasks}
            trend={attentionTasks > 0 ? 'warning' : 'good'}
          />
          <StatCard label={CHORE_LABELS.statCompletions} value={totalCompletions} />
        </StatStrip>
      </div>

      {openRounds.length > 0 && (
        <section data-guide="chores" className="mb-8">
          <h2 className="mb-3 text-lg font-semibold text-ui-text">{de('chores.turnsTitle')}</h2>
          <div className="sheet">
            {openRounds.map((round) => {
              const when = roundWhenText(de, round, today, STAFF_INTL)
              const who =
                round.residentId && round.residentCode
                  ? residentName({
                      code: round.residentCode,
                      displayName: round.residentDisplayName,
                    })
                  : de('chores.turnNobody')
              return (
                <SheetLink
                  key={round.id}
                  guide={when.overdue ? 'chore-late' : undefined}
                  href={`/chores/${round.taskId}`}
                  title={`${who} · ${round.title}`}
                  detail={[round.unitCode, when.overdue ? null : when.text]
                    .filter(Boolean)
                    .join(' · ')}
                  trailing={
                    when.overdue ? (
                      <span className="badge badge-pending">{when.text}</span>
                    ) : undefined
                  }
                />
              )
            })}
          </div>
          <ShowMore path="/chores" params={params} shown={shown} total={openRounds[0].total} />
        </section>
      )}

      <FoldSection title={C.perUnitTitle} hint={C.perUnitHint(homesTotal)} className="">
        {homes.length === 0 ? (
          <p className="py-6 text-center text-ui-muted">{C.noUnits}</p>
        ) : (
          <div className="-mx-4 divide-y divide-ui-border sm:-mx-5">
            {homes.map((unit) => (
              <SheetLink
                key={unit.id}
                href={`/housing/${unit.id}`}
                title={unit.address}
                detail={C.unitLine(unit.code, unit.residents, unit.activeTasks)}
                trailing={
                  unit.attentionTasks > 0 ? (
                    <span className="badge badge-pending">
                      {unit.attentionTasks} {C.attention}
                    </span>
                  ) : undefined
                }
              />
            ))}
            <ShowMore path="/chores" params={params} shown={shown} total={homesTotal} />
          </div>
        )}
      </FoldSection>
    </div>
  )
}
