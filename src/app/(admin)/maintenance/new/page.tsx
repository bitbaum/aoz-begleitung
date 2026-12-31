import { AnswerForm } from '@/components/ui/AnswerForm'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { createMaintenanceRequest } from '@/lib/actions'
import { requirePermission } from '@/lib/auth'
import { loadChoices } from '@/lib/choices/load'

export const metadata: Metadata = { title: 'Neue Wartungsanfrage' }
import {
  MAINTENANCE_CATEGORY_LABELS,
  MAINTENANCE_PRIORITY_LABELS,
  MAINTENANCE_PAGE_LABELS,
  UI_LABELS,
} from '@/lib/constants'
import { FormValidationUX } from '@/components/forms'
import { ChoiceField } from '@/components/forms/ChoiceField'
import { HomeAndSpotFields } from '@/components/forms/HomeAndSpotFields'
import { SubmitButton } from '@/components/ui'
import { PageHeader } from '@/components/ui/Page'
import { TextBox } from '@/components/ui/TextBox'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ unit?: string; spot?: string }>
}

/** Creating a repair ticket is a write. @see ../page.tsx for why this was missing. */
export default async function NewMaintenanceRequestPage({ searchParams }: Props) {
  const viewer = await requirePermission('maintenance:write')
  const params = await searchParams

  const [homes, people] = await Promise.all([
    loadChoices(viewer, 'homes:open', params.unit),
    loadChoices(viewer, 'people:in-care'),
  ])

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <PageHeader
          title={MAINTENANCE_PAGE_LABELS.newTitle}
          backHref="/maintenance"
          backLabel={MAINTENANCE_PAGE_LABELS.backToList}
        />
      </div>

      <div className="card">
        <AnswerForm
          id="maintenance-new-form"
          action={createMaintenanceRequest}
          className="space-y-6"
        >
          <div
            id="maintenance-new-validation-summary"
            className="hidden alert-error"
            role="alert"
          />
          <FormValidationUX
            formId="maintenance-new-form"
            summaryId="maintenance-new-validation-summary"
          />

          {/* Location Section */}
          <div className="space-y-4">
            <h2 className="font-semibold text-ui-text">
              {MAINTENANCE_PAGE_LABELS.sectionLocation}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <HomeAndSpotFields
                homes={homes}
                homeLabel={MAINTENANCE_PAGE_LABELS.fieldUnit}
                homePlaceholder={UI_LABELS.selectPlaceholder}
                spotLabel={MAINTENANCE_PAGE_LABELS.fieldSpot}
                spotPlaceholder={MAINTENANCE_PAGE_LABELS.fieldSpotDefault}
                defaultHome={params.unit}
                defaultSpot={params.spot}
              />
            </div>
            <div>
              <label className="label" htmlFor="field-location">
                {MAINTENANCE_PAGE_LABELS.fieldLocationDetails}
              </label>
              <input
                id="field-location"
                type="text"
                name="location"
                placeholder={MAINTENANCE_PAGE_LABELS.fieldLocationPlaceholder}
                className="input"
              />
            </div>
          </div>

          {/* Request Details */}
          <div className="space-y-4">
            <h2 className="font-semibold text-ui-text">{MAINTENANCE_PAGE_LABELS.sectionRequest}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label" htmlFor="field-category">
                  {MAINTENANCE_PAGE_LABELS.fieldCategory}
                </label>
                <select id="field-category" name="category" required className="input">
                  <option value="">{UI_LABELS.selectPlaceholder}</option>
                  {Object.entries(MAINTENANCE_CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="field-priority">
                  {MAINTENANCE_PAGE_LABELS.fieldPriority}
                </label>
                <select
                  id="field-priority"
                  name="priority"
                  required
                  className="input"
                  defaultValue="NORMAL"
                >
                  {Object.entries(MAINTENANCE_PRIORITY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="field-title">
                {MAINTENANCE_PAGE_LABELS.fieldTitle}
              </label>
              <input
                id="field-title"
                type="text"
                name="title"
                required
                placeholder={MAINTENANCE_PAGE_LABELS.fieldTitlePlaceholder}
                className="input"
              />
            </div>
            <div>
              <TextBox
                label={MAINTENANCE_PAGE_LABELS.fieldDescription}
                name="description"
                required
                rows={4}
                placeholder={MAINTENANCE_PAGE_LABELS.fieldDescriptionPlaceholder}
              />
            </div>
          </div>

          {/* Reporter */}
          <div className="space-y-4">
            <h2 className="font-semibold text-ui-text">
              {MAINTENANCE_PAGE_LABELS.sectionReporter}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reported-by" className="label">
                  {MAINTENANCE_PAGE_LABELS.fieldResident}
                </label>
                <ChoiceField
                  id="reported-by"
                  name="reportedById"
                  choices={people}
                  placeholder={MAINTENANCE_PAGE_LABELS.fieldResidentDefault}
                />
              </div>
              <div>
                <label className="label" htmlFor="field-reporter-name">
                  {MAINTENANCE_PAGE_LABELS.fieldReporterName}
                </label>
                <input
                  id="field-reporter-name"
                  type="text"
                  name="reporterName"
                  placeholder={MAINTENANCE_PAGE_LABELS.fieldReporterNamePlaceholder}
                  className="input"
                />
              </div>
            </div>
          </div>

          {/* Submit */}
          <div className="save-bar flex flex-wrap items-center gap-3">
            <Link href="/maintenance" className="btn-ghost">
              {UI_LABELS.cancel}
            </Link>
            <SubmitButton className="btn-primary">{MAINTENANCE_PAGE_LABELS.submit}</SubmitButton>
          </div>
        </AnswerForm>
      </div>
    </div>
  )
}
