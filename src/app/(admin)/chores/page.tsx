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
import { and, eq, inArray, asc, isNull } from 'drizzle-orm'
import Link from 'next/link'
import { StatCard } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/Page'
import { requirePermission } from '@/lib/auth'
import { unitIdInWorld, unitWorldFilter } from '@/lib/simulation/world'

export const metadata: Metadata = { title: 'Haushaltsaufgaben' }
import { CHORE_LABELS } from '@/lib/config/household-tasks'
import { createTranslator } from '@/lib/i18n'
import { roundWhenText } from '@/lib/i18n/chore-turn-labels'
import { zurichDay } from '@/lib/chores/adapt'
import { residentName } from '@/lib/utils/resident-name'

const de = createTranslator('de')

const C = CHORE_LABELS.admin

export const dynamic = 'force-dynamic'

export default async function AdminChoresPage() {
  const user = await requirePermission('housing:read')
  // Overall stats — only the viewer's world's flats count.
  const taskInWorld = unitIdInWorld(user, householdTask.housingUnitId)
  const [totalTasks, activeTasks, attentionTasks, totalCompletions] = await Promise.all([
    db.$count(householdTask, taskInWorld),
    db.$count(householdTask, and(taskInWorld, eq(householdTask.isCompleted, false))),
    db.$count(householdTask, and(taskInWorld, eq(householdTask.currentStatus, 'NEEDS_ATTENTION'))),
    db.$count(
      taskCompletion,
      inArray(
        taskCompletion.taskId,
        db.select({ id: householdTask.id }).from(householdTask).where(taskInWorld),
      ),
    ),
  ])

  // Per-unit summary
  const units = await db.query.housingUnit.findMany({
    where: and(inArray(housingUnit.status, ['AVAILABLE', 'FULL']), unitWorldFilter(user)),
    columns: {
      id: true,
      code: true,
      address: true,
    },
    with: {
      householdTasks: {
        columns: {
          id: true,
          currentStatus: true,
          isCompleted: true,
        },
      },
      placements: {
        where: eq(placement.status, 'ACTIVE'),
        columns: { id: true },
      },
    },
    orderBy: [asc(housingUnit.code)],
  })

  const unitSummaries = units
    .filter((u) => u.householdTasks.length > 0 || u.placements.length > 0)
    .map((unit) => ({
      id: unit.id,
      code: unit.code,
      address: unit.address,
      totalTasks: unit.householdTasks.length,
      activeTasks: unit.householdTasks.filter((t) => !t.isCompleted).length,
      attentionTasks: unit.householdTasks.filter((t) => t.currentStatus === 'NEEDS_ATTENTION')
        .length,
      residents: unit.placements.length,
    }))

  // Every open round in the viewer's world: whose turn, in which flat. The
  // rounds are brought up to date by the daily cron and whenever a flat looks.
  const today = zurichDay(new Date())
  const openRounds = await db
    .select({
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
    .where(
      and(
        eq(choreOccurrence.status, 'OPEN'),
        isNull(householdTask.archivedAt),
        unitIdInWorld(user, choreOccurrence.housingUnitId),
      ),
    )
    .orderBy(asc(choreOccurrence.dueDate))
    .limit(100)

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={C.pageTitle}
          actions={
            <Link href="/chores/new" className="btn-secondary">
              {CHORE_LABELS.actions.create}
            </Link>
          }
        />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
        <StatCard label={CHORE_LABELS.statTotal} value={totalTasks} />
        <StatCard label={CHORE_LABELS.statActive} value={activeTasks} />
        <StatCard
          label={CHORE_LABELS.statNeedsAttention}
          value={attentionTasks}
          trend={attentionTasks > 0 ? 'warning' : 'good'}
        />
        <StatCard label={CHORE_LABELS.statCompletions} value={totalCompletions} />
      </div>

      {openRounds.length > 0 && (
        <div className="card mb-6">
          <h2 className="font-semibold text-ui-text mb-4">{de('chores.turnsTitle')}</h2>
          <ul className="divide-y divide-ui-border">
            {openRounds.map((round) => {
              const when = roundWhenText(de, round, today, 'de-CH')
              return (
                <li
                  key={round.id}
                  className="py-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm"
                >
                  <Link
                    href={`/chores/${round.taskId}`}
                    className="font-medium text-brand-primary hover:underline"
                  >
                    {round.title}
                  </Link>
                  <Link href={`/housing/${round.unitId}`} className="text-ui-muted hover:underline">
                    {round.unitCode}
                  </Link>
                  {round.residentId && round.residentCode ? (
                    <Link
                      href={`/residents/${round.residentId}`}
                      className="text-brand-primary hover:underline"
                    >
                      {residentName({
                        code: round.residentCode,
                        displayName: round.residentDisplayName,
                      })}
                    </Link>
                  ) : (
                    <span className="text-ui-muted">{de('chores.turnNobody')}</span>
                  )}
                  <span className={when.overdue ? 'text-status-warning-text' : 'text-ui-muted'}>
                    {when.text}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Unit table */}
      <div className="card">
        <h2 className="font-semibold text-ui-text mb-4">{C.perUnitTitle}</h2>

        {unitSummaries.length === 0 ? (
          <p className="text-ui-muted text-center py-8">{C.noUnits}</p>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="md:hidden space-y-3">
              {unitSummaries.map((unit) => (
                <div key={unit.id} className="border border-ui-border rounded-lg p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/housing/${unit.id}`}
                        className="text-brand-primary hover:underline font-medium"
                      >
                        {unit.code}
                      </Link>
                      <p className="text-sm text-ui-muted mt-1">{unit.address}</p>
                    </div>
                    {unit.attentionTasks > 0 ? (
                      <span className="chip-warning">
                        {unit.attentionTasks} {C.attention}
                      </span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
                    <div className="bg-ui-subtle rounded p-2 text-center">
                      <p className="text-ui-muted">{C.colResidents}</p>
                      <p className="font-semibold text-ui-text">{unit.residents}</p>
                    </div>
                    <div className="bg-ui-subtle rounded p-2 text-center">
                      <p className="text-ui-muted">{C.colTasks}</p>
                      <p className="font-semibold text-ui-text">{unit.totalTasks}</p>
                    </div>
                    <div className="bg-ui-subtle rounded p-2 text-center">
                      <p className="text-ui-muted">{C.colActive}</p>
                      <p className="font-semibold text-ui-text">{unit.activeTasks}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ui-border">
                    <th scope="col" className="text-left py-3 px-2 font-medium text-ui-muted">
                      {C.colUnit}
                    </th>
                    <th scope="col" className="text-left py-3 px-2 font-medium text-ui-muted">
                      {C.colAddress}
                    </th>
                    <th scope="col" className="text-center py-3 px-2 font-medium text-ui-muted">
                      {C.colResidents}
                    </th>
                    <th scope="col" className="text-center py-3 px-2 font-medium text-ui-muted">
                      {C.colTasks}
                    </th>
                    <th scope="col" className="text-center py-3 px-2 font-medium text-ui-muted">
                      {C.colActive}
                    </th>
                    <th scope="col" className="text-center py-3 px-2 font-medium text-ui-muted">
                      {C.attention}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {unitSummaries.map((unit) => (
                    <tr key={unit.id} className="border-b border-ui-border hover:bg-ui-subtle">
                      <td className="py-3 px-2 font-medium">
                        <Link
                          href={`/housing/${unit.id}`}
                          className="text-brand-primary hover:underline"
                        >
                          {unit.code}
                        </Link>
                      </td>
                      <td className="py-3 px-2 text-ui-muted">{unit.address}</td>
                      <td className="py-3 px-2 text-center">{unit.residents}</td>
                      <td className="py-3 px-2 text-center">{unit.totalTasks}</td>
                      <td className="py-3 px-2 text-center">{unit.activeTasks}</td>
                      <td className="py-3 px-2 text-center">
                        {unit.attentionTasks > 0 ? (
                          <span className="chip-warning">{unit.attentionTasks}</span>
                        ) : (
                          <span className="text-ui-muted">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
