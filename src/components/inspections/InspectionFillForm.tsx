'use client'

/**
 * The inspector's checklist, on a phone in a stairwell: the template's
 * questions (the survey form engine), then findings. A finding marked "muss
 * repariert werden" becomes a maintenance request when this is submitted.
 */

import { useActionState, useState } from 'react'
import { submitInspection, type InspectionActionState } from '@/lib/actions/inspections'
import { QuestionFields, type RenderedQuestion } from '@/components/surveys/QuestionFields'
import { TextBox } from '@/components/ui/TextBox'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { MAINTENANCE_CATEGORY_LABELS } from '@/lib/constants/labels'
import { MAX_FINDINGS } from '@/lib/config/inspections'
import type { FindingCategory } from '@/lib/housing-ops/inspections'

interface DraftFinding {
  key: number
  description: string
  location: string
  category: FindingCategory
  needsRepair: boolean
}

export function InspectionFillForm({
  inspectionId,
  questions,
  categories,
  defaultCategory,
}: {
  inspectionId: string
  questions: RenderedQuestion[]
  categories: readonly FindingCategory[]
  defaultCategory: FindingCategory
}) {
  const [state, formAction, pending] = useActionState<InspectionActionState, FormData>(
    submitInspection,
    {},
  )
  const [findings, setFindings] = useState<DraftFinding[]>([])
  const [nextKey, setNextKey] = useState(1)

  if (state.ok) {
    return (
      <p role="status" className="alert-success">
        {state.message}
      </p>
    )
  }

  const update = (key: number, patch: Partial<DraftFinding>) =>
    setFindings((all) => all.map((f) => (f.key === key ? { ...f, ...patch } : f)))

  const payload = JSON.stringify(
    findings
      .filter((f) => f.description.trim() !== '')
      .map(({ description, location, category, needsRepair }) => ({
        description,
        location: location || undefined,
        category,
        needsRepair,
      })),
  )

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="inspectionId" value={inspectionId} />
      <input type="hidden" name="findings" value={payload} />

      <QuestionFields
        questions={questions}
        labels={{ textHint: L.fillTextHint, otherPlaceholder: '' }}
      />

      <section className="card space-y-4" aria-labelledby="findings-heading">
        <h2 id="findings-heading" className="font-semibold text-ui-text">
          {L.findingsTitle}
        </h2>
        <p className="text-sm text-ui-muted">{L.findingsHint}</p>
        {findings.map((finding) => (
          <div key={finding.key} className="space-y-3 rounded-lg border border-ui-border p-3">
            <TextBox
              label={L.findingDescription}
              value={finding.description}
              onValueChange={(description: string) => update(finding.key, { description })}
              rows={2}
              maxLength={1000}
            />
            <div>
              <label className="label" htmlFor={`finding-location-${finding.key}`}>
                {L.findingLocation}
              </label>
              <input
                id={`finding-location-${finding.key}`}
                className="input"
                value={finding.location}
                maxLength={200}
                onChange={(e) => update(finding.key, { location: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor={`finding-category-${finding.key}`}>
                {L.findingCategory}
              </label>
              <select
                id={`finding-category-${finding.key}`}
                className="input"
                value={finding.category}
                onChange={(e) =>
                  update(finding.key, { category: e.target.value as FindingCategory })
                }
              >
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {MAINTENANCE_CATEGORY_LABELS[category] ?? category}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex min-h-[44px] items-center gap-3 text-ui-text">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={finding.needsRepair}
                onChange={(e) => update(finding.key, { needsRepair: e.target.checked })}
              />
              {L.findingNeedsRepair}
            </label>
            <button
              type="button"
              className="min-h-[44px] text-sm text-ui-muted hover:underline"
              onClick={() => setFindings((all) => all.filter((f) => f.key !== finding.key))}
            >
              {L.findingRemove}
            </button>
          </div>
        ))}
        {findings.length < MAX_FINDINGS && (
          <button
            type="button"
            className="btn-outline min-h-[44px] w-full sm:w-auto"
            onClick={() => {
              setFindings((all) => [
                ...all,
                {
                  key: nextKey,
                  description: '',
                  location: '',
                  category: defaultCategory,
                  needsRepair: false,
                },
              ])
              setNextKey((k) => k + 1)
            }}
          >
            {L.findingAdd}
          </button>
        )}
      </section>

      <TextBox name="summary" label={L.summaryLabel} rows={3} maxLength={2000} />

      {state.error && (
        <p role="alert" className="alert-error">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        className="btn-primary min-h-[44px] w-full sm:w-auto"
        disabled={pending}
      >
        {pending ? L.saving : L.submit}
      </button>
    </form>
  )
}
