import type { Metadata } from 'next'
import { PeopleImport } from '@/components/residents/PeopleImport'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { requirePermission } from '@/lib/auth'
import { BRAND } from '@/lib/config/brand'

export const metadata: Metadata = { title: 'Liste laden' }

/** The people an organisation already has, from the list it already keeps. */
export default async function PeopleImportPage() {
  await requirePermission('import:write')
  return (
    <PageShell>
      <PageHeader
        title="Liste laden"
        description="Ihre bestehende Liste genügt. Die Überschriften werden erkannt, was fehlt, bleibt offen."
        backHref="/residents"
        backLabel={BRAND.clientTermPlural}
      />
      <PeopleImport />
    </PageShell>
  )
}
