import { PageHeader } from '@/components/ui/Page'
import type { Metadata } from 'next'
import { db, placement as placementTable, satisfactionCheckIn } from '@/lib/db'
import { and, eq, desc } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import Link from '@/components/ui/Link'
import { createCheckInFromForm } from '@/lib/actions'
import { requirePermission } from '@/lib/auth'
import { residentIdInWorld } from '@/lib/simulation/world'
import {
  CHECK_IN_TYPE_LABELS,
  CHECKIN_FORM_LABELS,
  SATISFACTION_EMOJIS,
  SATISFACTION_LABELS,
  UI_LABELS,
} from '@/lib/constants'
import { SubmitButton } from '@/components/ui'
import { weeksBetween } from '@/lib/utils'
import { residentName } from '@/lib/utils/resident-name'
import { TextBox } from '@/components/ui/TextBox'

export const metadata: Metadata = { title: 'Check-in' }

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ rating?: string }>
}

export default async function NewCheckInPage({ params, searchParams }: Props) {
  const viewer = await requirePermission('residents:write')
  const { id } = await params
  const sp = await searchParams

  // Get placement with resident and housing info; the other world's answers 404.
  const placement = await db.query.placement.findFirst({
    where: and(eq(placementTable.id, id), residentIdInWorld(viewer, placementTable.residentId)),
    with: {
      resident: true,
      housingUnit: true,
      spot: true,
      checkIns: {
        orderBy: [desc(satisfactionCheckIn.createdAt)],
        limit: 5,
      },
    },
  })

  if (!placement || placement.status !== 'ACTIVE') {
    notFound()
  }

  // Calculate weeks since placement
  const weeksSinceStart = weeksBetween(placement.startDate)

  // Determine suggested check-in type
  const checkInCount = placement.checkIns.length
  const suggestedType = checkInCount === 0 ? 'INITIAL' : 'REGULAR'
  const prefilledRating = ['1', '2', '3', '4', '5'].includes(sp.rating || '')
    ? Number(sp.rating)
    : null

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <PageHeader
          backHref={`/residents/${placement.residentId}`}
          backLabel={residentName(placement.resident)}
          title={CHECKIN_FORM_LABELS.title}
          description={[
            residentName(placement.resident),
            [placement.housingUnit.code, placement.spot?.label || placement.spot?.code]
              .filter(Boolean)
              .join(', '),
            CHECKIN_FORM_LABELS.week(weeksSinceStart),
          ].join(' · ')}
        />
      </div>

      {/* Previous Check-ins Summary */}
      {checkInCount > 0 && (
        <div className="card mb-6 bg-status-info/8">
          <h2 className="text-lg font-semibold text-ui-text mb-3">
            {CHECKIN_FORM_LABELS.previousTitle}
          </h2>
          <div className="space-y-2">
            {placement.checkIns.slice(0, 3).map((checkIn) => (
              <div key={checkIn.id} className="flex items-center justify-between text-sm">
                <span className="text-ui-muted">
                  {CHECK_IN_TYPE_LABELS[checkIn.checkInType] || checkIn.checkInType}
                  {' · '}
                  {CHECKIN_FORM_LABELS.week(checkIn.weekNumber ?? 0)}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-medium">
                    {CHECKIN_FORM_LABELS.satisfactionScore(checkIn.overallSatisfaction)}
                  </span>
                  <span
                    className={`w-3 h-3 rounded-full ${
                      checkIn.overallSatisfaction >= 4
                        ? 'bg-status-success'
                        : checkIn.overallSatisfaction >= 3
                          ? 'bg-status-warning'
                          : 'bg-status-error'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Check-in Form */}
      <div className="card">
        <form action={createCheckInFromForm} className="space-y-6">
          <input type="hidden" name="placementId" value={placement.id} />
          {prefilledRating !== null && (
            <div className="rounded-lg border border-status-warning/30 bg-status-warning/5 px-4 py-3 text-sm text-status-warning-text">
              Vorbewertung übernommen: {prefilledRating}/5. Ergänzen Sie jetzt die Details, damit
              die Rückmeldung vollständig dokumentiert ist.
            </div>
          )}

          {/* Check-in Type */}
          <div>
            <label className="label" htmlFor="field-check-in-type">
              {CHECKIN_FORM_LABELS.typeLabel}
            </label>
            <select
              id="field-check-in-type"
              name="checkInType"
              required
              className="input"
              defaultValue={suggestedType}
            >
              {Object.entries(CHECK_IN_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Main Satisfaction Score */}
          <div>
            <label className="label">{CHECKIN_FORM_LABELS.overallLabel}</label>
            <div className="flex gap-2 mt-2">
              {[1, 2, 3, 4, 5].map((score) => (
                <label key={score} className="flex-1 cursor-pointer">
                  <input
                    type="radio"
                    name="overallSatisfaction"
                    value={score}
                    required
                    defaultChecked={prefilledRating === score}
                    className="sr-only peer"
                  />
                  <div className="text-center p-3 rounded-lg border-2 border-ui-border peer-checked:border-action peer-checked:bg-action/10 hover:bg-ui-subtle transition-colors">
                    <div className="text-2xl mb-1" aria-hidden="true">
                      {SATISFACTION_EMOJIS[score - 1]}
                    </div>
                    <div className="text-sm font-medium">{score}</div>
                    <div className="sr-only">{SATISFACTION_LABELS[score - 1]}</div>
                  </div>
                </label>
              ))}
            </div>
            <p className="text-xs text-ui-muted mt-1">{CHECKIN_FORM_LABELS.scaleHint}</p>
          </div>

          {/* Detailed Scores */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="label" htmlFor="field-roommate-relations">
                {CHECKIN_FORM_LABELS.roommatesLabel}
              </label>
              <select id="field-roommate-relations" name="roommateRelations" className="input">
                <option value="">{CHECKIN_FORM_LABELS.notRated}</option>
                {[1, 2, 3, 4, 5].map((score) => (
                  <option key={score} value={score}>
                    {score} - {CHECKIN_FORM_LABELS.scaleGeneral[score]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="field-facility-satisfaction">
                {CHECKIN_FORM_LABELS.facilityLabel}
              </label>
              <select
                id="field-facility-satisfaction"
                name="facilitySatisfaction"
                className="input"
              >
                <option value="">{CHECKIN_FORM_LABELS.notRated}</option>
                {[1, 2, 3, 4, 5].map((score) => (
                  <option key={score} value={score}>
                    {score} - {CHECKIN_FORM_LABELS.scaleGeneral[score]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="field-safety-feeling">
                {CHECKIN_FORM_LABELS.safetyLabel}
              </label>
              <select id="field-safety-feeling" name="safetyFeeling" className="input">
                <option value="">{CHECKIN_FORM_LABELS.notRated}</option>
                {[1, 2, 3, 4, 5].map((score) => (
                  <option key={score} value={score}>
                    {score} - {CHECKIN_FORM_LABELS.scaleSafety[score]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Text Feedback */}
          <div className="space-y-4">
            <div>
              <TextBox
                label={CHECKIN_FORM_LABELS.concernsLabel}
                name="concerns"
                rows={2}
                placeholder={CHECKIN_FORM_LABELS.concernsPlaceholder}
              />
            </div>
            <div>
              <TextBox
                label={CHECKIN_FORM_LABELS.improvementsLabel}
                name="improvements"
                rows={2}
                placeholder={CHECKIN_FORM_LABELS.improvementsPlaceholder}
              />
            </div>
            <div>
              <TextBox
                label={CHECKIN_FORM_LABELS.positivesLabel}
                name="positives"
                rows={2}
                placeholder={CHECKIN_FORM_LABELS.positivesPlaceholder}
              />
            </div>
          </div>

          {/* Staff Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="field-collected-by">
                {CHECKIN_FORM_LABELS.collectedByLabel}
              </label>
              <input
                id="field-collected-by"
                type="text"
                name="collectedBy"
                defaultValue={viewer.name ?? ''}
                placeholder={CHECKIN_FORM_LABELS.collectedByPlaceholder}
                className="input"
              />
            </div>
            <div className="flex items-center pt-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  name="isAnonymous"
                  value="true"
                  className="rounded border-ui-border-strong text-action focus:ring-action"
                />
                <span className="text-sm text-ui-muted">{CHECKIN_FORM_LABELS.anonymousLabel}</span>
              </label>
            </div>
          </div>

          {/* Submit */}
          <div className="save-bar flex flex-wrap items-center gap-3">
            <Link href={`/residents/${placement.residentId}`} className="btn-ghost">
              {UI_LABELS.cancel}
            </Link>
            <SubmitButton className="btn-primary">{CHECKIN_FORM_LABELS.submit}</SubmitButton>
          </div>
        </form>
      </div>
    </div>
  )
}
