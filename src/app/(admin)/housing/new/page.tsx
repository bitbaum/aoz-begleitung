import type { Metadata } from 'next'
import Link from 'next/link'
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
        <Link
          href="/housing"
          className="inline-flex items-center min-h-[44px] px-1 -ml-1 text-sm text-action hover:underline"
        >
          {HOUSING_NEW_LABELS.backLink}
        </Link>
        <h1 className="page-title">{HOUSING_NEW_LABELS.title}</h1>
        <p className="text-ui-muted">{HOUSING_NEW_LABELS.subtitle}</p>
      </div>

      {/* Process Indicator */}
      <div className="mb-6 flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="avatar-sm">1</div>
          <span className="text-sm font-medium text-ui-text">{HOUSING_NEW_LABELS.step1Label}</span>
        </div>
        <div className="flex-1 h-0.5 bg-ui-border" />
        <div className="flex items-center gap-2">
          <div className="avatar-sm bg-ui-border text-ui-muted">2</div>
          <span className="text-sm text-ui-muted">{HOUSING_NEW_LABELS.step2Label}</span>
        </div>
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
