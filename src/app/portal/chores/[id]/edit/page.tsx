import { and, eq, isNull } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import { db, householdTask, placement as placementTable, resident as residentTable } from '@/lib/db'
import { requireResidentCookie } from '@/lib/portal-auth'
import { getRequestTranslator } from '@/lib/i18n/request'
import { PageHeader } from '@/components/ui/Page'
import { EditChoreForm } from '@/components/chores/EditChoreForm'
import { parseFrequency } from '@/lib/chores/engine'
import { DEFAULT_GRACE_DAYS, zurichDay } from '@/lib/chores/adapt'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'

export const dynamic = 'force-dynamic'

/**
 * "I added the task and I cannot edit it" — now anyone living in the flat can:
 * the words, what counts as done, how often, who takes part. Every change is
 * kept in the task's history with its author.
 */
export default async function EditChorePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const residentCode = await requireResidentCookie('/portal')
  const { t } = await getRequestTranslator()

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    with: { placements: { where: eq(placementTable.status, 'ACTIVE'), limit: 1 } },
  })
  const placement = resident?.placements[0]
  if (!resident || !placement) redirect('/portal')

  const [task, flatmates] = await Promise.all([
    db.query.householdTask.findFirst({
      where: and(
        eq(householdTask.id, id),
        eq(householdTask.housingUnitId, placement.housingUnitId),
        isNull(householdTask.archivedAt),
      ),
    }),
    db.query.placement.findMany({
      where: and(
        eq(placementTable.housingUnitId, placement.housingUnitId),
        eq(placementTable.status, 'ACTIVE'),
      ),
      columns: {},
      with: { resident: { columns: RESIDENT_NAME_SELECT } },
    }),
  ])
  if (!task) notFound()

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={t('chores.editTitle')}
          description={task.title}
          backHref={`/portal/chores/${task.id}`}
          backLabel={task.title}
        />
      </div>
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
          frequency: parseFrequency(task.frequency),
          excludedResidentIds: task.excludedResidentIds ?? [],
          graceDays: task.graceDays,
        }}
        flatmates={flatmates.map((p) => p.resident)}
        endpoint={`/api/portal/chores/${task.id}`}
        doneHref={`/portal/chores/${task.id}`}
        archivedHref="/portal/chores"
        today={zurichDay(new Date())}
        defaultGraceDays={DEFAULT_GRACE_DAYS}
      />
    </div>
  )
}
