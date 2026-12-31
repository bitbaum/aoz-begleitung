import { PageHeader } from '@/components/ui/Page'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { HousingFormFields } from '@/components/forms'
import { SubmitButton } from '@/components/ui'
import { createHousingUnit } from '@/lib/actions'
import { HOUSING_NEW_LABELS, UI_LABELS } from '@/lib/constants'
import { requirePermission } from '@/lib/auth'

export const metadata: Metadata = { title: 'Neue Unterkunft' }

export const dynamic = 'force-dynamic'

export default async function NewHousingPage() {
  await requirePermission('housing:write')

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          backHref="/housing"
          backLabel={HOUSING_NEW_LABELS.backLink}
          title={HOUSING_NEW_LABELS.title}
          description={HOUSING_NEW_LABELS.subtitle}
        />
      </div>

      <form action={createHousingUnit} className="space-y-3">
        <HousingFormFields />

        {/* Actions */}
        <div className="save-bar flex flex-wrap items-center gap-3">
          <SubmitButton className="btn-primary">{HOUSING_NEW_LABELS.submit}</SubmitButton>
          <Link href="/housing" className="btn-ghost">
            {UI_LABELS.cancel}
          </Link>
        </div>
      </form>
    </div>
  )
}
