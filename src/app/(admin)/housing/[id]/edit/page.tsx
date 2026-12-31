import type { Metadata } from 'next'
import { db, housingUnit } from '@/lib/db'
import { and, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import Link from '@/components/ui/Link'
import { HousingFormFields, FormValidationUX } from '@/components/forms'
import { SubmitButton } from '@/components/ui'
import { PageHeader } from '@/components/ui/Page'
import { updateHousingUnit } from '@/lib/actions'
import { HousingDangerZone } from '@/components/housing/HousingDangerZone'
import { HOUSING_EDIT_LABELS } from '@/lib/constants'
import { HOUSING_STATUS_LABELS } from '@/lib/constants/labels/housing'
import { requirePermission } from '@/lib/auth'
import { unitWorldFilter } from '@/lib/simulation/world'

export const metadata: Metadata = { title: 'Unterkunft bearbeiten' }

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export default async function EditHousingPage({ params }: Props) {
  const viewer = await requirePermission('housing:write')
  const { id } = await params

  // A unit of the other world answers 404, like an unknown id.
  const unit = await db.query.housingUnit.findFirst({
    where: and(eq(housingUnit.id, id), unitWorldFilter(viewer)),
  })

  if (!unit) {
    notFound()
  }

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={HOUSING_EDIT_LABELS.title(unit.code)}
          description={HOUSING_EDIT_LABELS.subtitle}
          backHref={`/housing/${id}`}
          backLabel={HOUSING_EDIT_LABELS.backLink}
        />
      </div>

      <form id="housing-edit-form" action={updateHousingUnit} className="space-y-6">
        <input type="hidden" name="id" value={id} />

        <div id="housing-edit-validation-summary" className="hidden alert-error" role="alert" />
        <FormValidationUX formId="housing-edit-form" summaryId="housing-edit-validation-summary" />

        {/* Status — edit-only field: controls matching eligibility */}
        <div className="card">
          <h2 className="text-lg font-semibold text-ui-text mb-1">
            {HOUSING_EDIT_LABELS.statusLabel}
          </h2>
          <p className="text-sm text-ui-muted mb-4">{HOUSING_EDIT_LABELS.statusDescription}</p>
          <select name="status" defaultValue={unit.status} className="input max-w-xs">
            {Object.entries(HOUSING_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <HousingFormFields
          defaultValues={{
            code: unit.code,
            address: unit.address,
            totalBeds: unit.totalBeds,
            totalRooms: unit.totalRooms,
            sharedRooms: unit.sharedRooms,
            privateRooms: unit.privateRooms,
            sharedBathrooms: unit.sharedBathrooms,
            privateBathrooms: unit.privateBathrooms,
            sharedKitchen: unit.sharedKitchen,
            privateKitchen: unit.privateKitchen,
            groundFloor: unit.groundFloor,
            wheelchairAccess: unit.wheelchairAccess,
            elevator: unit.elevator,
            smokingAllowed: unit.smokingAllowed,
            petsAllowed: unit.petsAllowed,
            quietHours: unit.quietHours,
            nearPublicTransport: unit.nearPublicTransport,
            nearHealthServices: unit.nearHealthServices,
            nearSchools: unit.nearSchools,
            notes: unit.notes,
          }}
          isEdit
        />

        {/* Actions */}
        <div className="save-bar flex flex-wrap items-center gap-3">
          <SubmitButton className="btn-primary">{HOUSING_EDIT_LABELS.submit}</SubmitButton>
          <Link href={`/housing/${id}`} className="btn-ghost">
            {HOUSING_EDIT_LABELS.cancel}
          </Link>
        </div>
      </form>

      <HousingDangerZone housingUnitId={id} code={unit.code} />
    </div>
  )
}
