import { redirect } from 'next/navigation'
import { db, resident as residentTable, placement as placementTable } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { CreateChoreForm } from '@/components/portal/CreateChoreForm'
import { getRequestTranslator } from '@/lib/i18n/request'
import { requireResidentCookie } from '@/lib/portal-auth'
import { PageHeader } from '@/components/ui/Page'

export const dynamic = 'force-dynamic'

export default async function NewChorePage() {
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

  if (!resident || !resident.placements[0]) {
    redirect('/portal')
  }

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={t('chores.create')}
          description={t('chores.createSubtitle')}
          backHref="/portal/chores"
          backLabel={t('chores.title')}
        />
      </div>

      <CreateChoreForm />
    </div>
  )
}
