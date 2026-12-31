import { BRAND } from '@/lib/config/brand'
import type { Metadata } from 'next'
import { db, resident as residentTable } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import Link from '@/components/ui/Link'
import { ResidentFormFields, FormValidationUX } from '@/components/forms'
import { SubmitButton } from '@/components/ui'
import { PageHeader } from '@/components/ui/Page'
import { updateResident } from '@/lib/actions'
import { ResidentDangerZone } from '@/components/residents/ResidentDangerZone'
import { RESIDENT_EDIT_LABELS } from '@/lib/constants'
import { residentName } from '@/lib/utils/resident-name'
import { requirePermission } from '@/lib/auth'
import { inViewerWorld } from '@/lib/simulation/world'

export const metadata: Metadata = { title: `${BRAND.clientTerm} bearbeiten` }

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export default async function EditResidentPage({ params }: Props) {
  const staff = await requirePermission('residents:write')
  const { id } = await params

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.id, id),
  })

  // Another world's file does not exist for this viewer. @see lib/simulation/world.ts
  if (!resident || !inViewerWorld(staff, resident)) {
    notFound()
  }

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={RESIDENT_EDIT_LABELS.title(residentName(resident))}
          description={RESIDENT_EDIT_LABELS.subtitle}
          backHref={`/residents/${id}`}
          backLabel={RESIDENT_EDIT_LABELS.backLink}
        />
      </div>

      <form id="resident-edit-form" action={updateResident} className="space-y-6">
        <input type="hidden" name="id" value={id} />

        <div id="resident-edit-validation-summary" className="hidden alert-error" role="alert" />
        <FormValidationUX
          formId="resident-edit-form"
          summaryId="resident-edit-validation-summary"
        />

        <ResidentFormFields
          defaultValues={{
            code: resident.code,
            ageRange: resident.ageRange,
            gender: resident.gender,
            familyStatus: resident.familyStatus,
            sleepSchedule: resident.sleepSchedule,
            noiseTolerance: resident.noiseTolerance,
            cleanlinessPractice: resident.cleanlinessPractice,
            cleanlinessExpectation: resident.cleanlinessExpectation,
            chaosTolerance: resident.chaosTolerance,
            socialStyle: resident.socialStyle,
            languages: resident.languages,
            smokingStatus: resident.smokingStatus,
            dietaryNeeds: resident.dietaryNeeds,
            mobilityNeeds: resident.mobilityNeeds,
            medicalEquipment: resident.medicalEquipment,
            petTolerance: resident.petTolerance,
            sharedBathroom: resident.sharedBathroom,
            sharedKitchen: resident.sharedKitchen,
            privacyNeed: resident.privacyNeed,
            // Household fields
            choresContribution: resident.choresContribution,
            recyclingKnowledge: resident.recyclingKnowledge,
            // Health/Support fields
            roomSharingStatus: resident.roomSharingStatus,
            hasNightDisturbances: resident.hasNightDisturbances,
            needsQuietEnvironment: resident.needsQuietEnvironment,
            hasSleepEquipment: resident.hasSleepEquipment,
            supportLevel: resident.supportLevel,
            livingSkillsSupport: resident.livingSkillsSupport,
            // Medical documentation
            hasMedicalDocumentation: resident.hasMedicalDocumentation,
            medicalDocType: resident.medicalDocType,
            medicalDocDate: resident.medicalDocDate,
            medicalDocNotes: resident.medicalDocNotes,
            notes: resident.notes,
          }}
          isEdit
        />

        {/* Actions */}
        <div className="save-bar flex flex-wrap items-center gap-3">
          <SubmitButton className="btn-primary">{RESIDENT_EDIT_LABELS.submit}</SubmitButton>
          <Link href={`/residents/${id}`} className="btn-ghost">
            {RESIDENT_EDIT_LABELS.cancel}
          </Link>
        </div>
      </form>

      <ResidentDangerZone residentId={id} residentCode={resident.code} />
    </div>
  )
}
