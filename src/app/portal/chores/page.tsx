import type { Metadata } from 'next'
import { getRequestTranslator } from '@/lib/i18n/request'
import {
  db,
  resident as residentTable,
  placement as placementTable,
  householdTask,
  taskCompletion,
  taskAttentionFlag,
  taskRequest,
} from '@/lib/db'
import { and, eq, desc, inArray, isNull } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.chores') }
}
import { ChoreList } from '@/components/portal/ChoreList'
import { requireResidentCookie } from '@/lib/portal-auth'
import { RESIDENT_NAME_SELECT } from '@/lib/utils/resident-name'
import { loadChoreBalances } from '@/lib/chores/summary'
import { loadTurnBoard } from '@/lib/chores/board'
import { ChoreTurnsBoard } from '@/components/portal/ChoreTurnsBoard'
import { ChorePauseForm } from '@/components/portal/ChorePauseForm'

export const dynamic = 'force-dynamic'

export default async function ChoresPage() {
  const residentCode = await requireResidentCookie('/portal')
  const { t } = await getRequestTranslator()

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    with: {
      placements: {
        where: eq(placementTable.status, 'ACTIVE'),
        limit: 1,
      },
    },
  })

  if (!resident) {
    redirect('/portal')
  }

  const placement = resident.placements[0]
  if (!placement) {
    return (
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-ui-text mb-2">{t('chores.title')}</h1>
        <p className="text-ui-muted">{t('chores.noPlacement')}</p>
      </div>
    )
  }

  // tasks and balances both only need placement.housingUnitId — fetch in parallel
  // The board reconciles the flat first, so balances read after it.
  const board = await loadTurnBoard(placement.housingUnitId)
  const [tasks, balances] = await Promise.all([
    db.query.householdTask.findMany({
      where: and(
        eq(householdTask.housingUnitId, placement.housingUnitId),
        isNull(householdTask.archivedAt),
      ),
      with: {
        completions: {
          orderBy: [desc(taskCompletion.completedAt)],
          limit: 1,
          with: { completedBy: { columns: RESIDENT_NAME_SELECT } },
        },
        attentionFlags: {
          where: eq(taskAttentionFlag.isResolved, false),
        },
        requests: {
          where: inArray(taskRequest.status, ['PENDING', 'ACCEPTED']),
        },
        createdByResident: { columns: RESIDENT_NAME_SELECT },
      },
      orderBy: [
        desc(householdTask.currentStatus),
        desc(householdTask.priority),
        desc(householdTask.createdAt),
      ],
    }),
    loadChoreBalances(placement.housingUnitId),
  ])

  // Serialize dates for client component
  const serializedTasks = JSON.parse(JSON.stringify(tasks))

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-ui-text">{t('chores.title')}</h1>
          <p className="text-ui-muted mt-1">{t('chores.subtitle')}</p>
        </div>
        <Link
          href="/portal/chores/new"
          className="btn-primary min-h-[44px] px-4 flex items-center gap-2"
        >
          + {t('chores.create')}
        </Link>
      </div>

      <ChoreTurnsBoard
        rounds={board.rounds}
        pauses={board.pauses}
        today={board.today}
        viewerId={resident.id}
      />

      <ChoreList tasks={serializedTasks} balances={balances} currentResidentId={resident.id} />

      <div className="mt-6">
        <ChorePauseForm
          today={board.today}
          pauses={board.pauses
            .filter((p) => p.residentId === resident.id)
            .map(({ id, startsOn, endsOn, reason }) => ({ id, startsOn, endsOn, reason }))}
        />
      </div>
    </div>
  )
}
