import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { notFound, redirect } from 'next/navigation'
import { getCurrentUser, hasPermission } from '@/lib/auth'
import { idSchema } from '@/lib/validation/schemas'
import { PageHeader } from '@/components/ui/Page'
import { TextBox } from '@/components/ui/TextBox'
import { ScheduleInspectionForm } from '@/components/inspections/ScheduleInspectionForm'
import { InspectionFillForm } from '@/components/inspections/InspectionFillForm'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { cancelInspection } from '@/lib/actions/inspections'
import { getInspectionDetail } from '@/lib/housing-ops/queries'
import { listInspectors } from '@/lib/housing-ops/inspector-accounts'
import {
  canCancel,
  canSchedule,
  defaultFindingCategory,
  FINDING_CATEGORIES,
  mayFillInspection,
  mayOpenInspection,
} from '@/lib/housing-ops/inspections'
import { formatWindow } from '@/lib/housing-ops/format'
import { INSPECTION_KIND_LABELS, INSPECTION_STATUS_LABELS } from '@/lib/config/inspections'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'
import { MAINTENANCE_CATEGORY_LABELS } from '@/lib/constants/labels'
import { choicesOf, fieldName, localize, type SurveyQuestion } from '@/lib/surveys/questions'
import { formatZurichDateTime, toDatetimeLocalInput } from '@/lib/utils/local-time'

export const metadata: Metadata = { title: L.pageTitle }
export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

/** A stored answer in words — the German the inspector chose from. */
function answerText(question: SurveyQuestion, answer: unknown): string | null {
  if (answer === undefined || answer === null) return null
  if (question.type === 'text') return typeof answer === 'string' ? answer : null
  const label = (id: string) => {
    const choice = choicesOf(question).find((c) => c.id === id)
    return choice ? localize(choice.label, STAFF_LANGUAGE) : id
  }
  if (typeof answer === 'string') return label(answer)
  if (typeof answer === 'object' && Array.isArray((answer as { selected?: unknown }).selected)) {
    return (answer as { selected: string[] }).selected.map(label).join(', ')
  }
  return null
}

/**
 * One inspection. Managers plan, reschedule, cancel and read the result; the
 * assigned inspector fills the checklist. Anyone else — including an inspector
 * whose visit this is not — gets the same 404 as an id that does not exist.
 */
export default async function InspectionPage({ params }: Props) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const { id } = await params
  const parsedId = idSchema.safeParse(id)
  const detail = parsedId.success ? await getInspectionDetail(user, parsedId.data) : null
  if (!detail || !mayOpenInspection(user, detail)) notFound()

  const manager = hasPermission(user, 'inspections:manage')
  const fill = mayFillInspection(user, detail)
  const inspectors = manager && canSchedule(detail.status) ? await listInspectors(user) : []
  const questions = detail.questions ?? []

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title={INSPECTION_KIND_LABELS[detail.kind]}
        description={`${detail.unit.code} · ${detail.unit.address}${detail.spotLabel ? ` · ${L.room} ${detail.spotLabel}` : ''}`}
        backHref={manager ? '/inspections' : '/inspections/mine'}
        backLabel={manager ? L.back : L.backMine}
      />

      <div className="card space-y-1 p-4 text-sm">
        <p>
          <span className="font-medium">{L.colStatus}:</span>{' '}
          {INSPECTION_STATUS_LABELS[detail.status]}
        </p>
        <p>
          <span className="font-medium">{L.colWhen}:</span>{' '}
          {detail.scheduledFor && detail.scheduledUntil
            ? formatWindow(detail.scheduledFor, detail.scheduledUntil)
            : L.unscheduled}
        </p>
        {manager && (
          <p>
            <span className="font-medium">{L.colInspector}:</span>{' '}
            {detail.inspectorName ?? L.nobody}
          </p>
        )}
        {manager && detail.residentsNotifiedAt && (
          <p className="text-ui-muted">
            {L.notified} {formatZurichDateTime(detail.residentsNotifiedAt)}
          </p>
        )}
        {detail.status === 'CANCELLED' && (
          <p className="text-ui-muted">
            {L.cancelled}
            {detail.cancelReason ? ` ${detail.cancelReason}` : ''}
          </p>
        )}
      </div>

      {manager && canSchedule(detail.status) && (
        <section aria-labelledby="schedule" className="card space-y-4 p-4">
          <h2 id="schedule" className="text-lg font-semibold text-ui-text">
            {detail.status === 'SCHEDULED' ? L.rescheduleTitle : L.scheduleTitle}
          </h2>
          <ScheduleInspectionForm
            inspectionId={detail.id}
            inspectors={inspectors}
            rescheduling={detail.status === 'SCHEDULED'}
            current={{
              inspectorId: detail.inspectorId,
              from: detail.scheduledFor ? toDatetimeLocalInput(detail.scheduledFor) : '',
              until: detail.scheduledUntil ? toDatetimeLocalInput(detail.scheduledUntil) : '',
            }}
          />
        </section>
      )}

      {fill && (
        <section data-guide="checklist" aria-labelledby="fill" className="space-y-4">
          <h2 id="fill" className="text-lg font-semibold text-ui-text">
            {L.fillTitle}
          </h2>
          <InspectionFillForm
            inspectionId={detail.id}
            categories={FINDING_CATEGORIES}
            defaultCategory={defaultFindingCategory(detail.kind)}
            questions={questions.map((question) => ({
              id: question.id,
              name: fieldName(question.id),
              type: question.type,
              prompt: localize(question.prompt, STAFF_LANGUAGE),
              choices: choicesOf(question).map((choice) => ({
                id: choice.id,
                label: localize(choice.label, STAFF_LANGUAGE),
              })),
              otherLabel:
                question.type === 'multi' && question.other
                  ? localize(question.other.label, STAFF_LANGUAGE)
                  : null,
            }))}
          />
        </section>
      )}

      {detail.status === 'DONE' && (
        <section data-guide="results" aria-labelledby="results" className="card space-y-4 p-4">
          <h2 id="results" className="text-lg font-semibold text-ui-text">
            {L.resultsTitle}
          </h2>
          <dl className="space-y-2 text-sm">
            {questions.map((question) => {
              const text = answerText(question, detail.answers?.[question.id])
              if (!text) return null
              return (
                <div key={question.id}>
                  <dt className="text-ui-muted">{localize(question.prompt, STAFF_LANGUAGE)}</dt>
                  <dd className="text-ui-text">{text}</dd>
                </div>
              )
            })}
          </dl>
          {detail.summary && (
            <div className="text-sm">
              <p className="text-ui-muted">{L.summary}</p>
              <p className="whitespace-pre-line text-ui-text">{detail.summary}</p>
            </div>
          )}
          <h3 className="font-semibold text-ui-text">{L.findingsTitle}</h3>
          {detail.findings.length === 0 ? (
            <p className="text-sm text-ui-muted">{L.findingsNone}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {detail.findings.map((finding) => (
                <li key={finding.id} className="tile p-3">
                  <p className="whitespace-pre-line text-ui-text">{finding.description}</p>
                  <p className="text-ui-muted">
                    {[
                      finding.location,
                      finding.category
                        ? (MAINTENANCE_CATEGORY_LABELS[finding.category] ?? finding.category)
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {finding.maintenanceRequest && manager && (
                    <Link
                      href={`/maintenance/${finding.maintenanceRequest.id}`}
                      className="inline-flex min-h-[44px] items-center text-action hover:underline"
                    >
                      {L.findingRepairOpen}
                    </Link>
                  )}
                  {finding.needsRepair && !manager && (
                    <p className="text-ui-muted">{L.findingRepair}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Stays mounted once cancelled: the answer says who still needs a call. */}
      {manager && (canCancel(detail.status) || detail.status === 'CANCELLED') && (
        <AnswerForm
          action={cancelInspection}
          className={canCancel(detail.status) ? 'card space-y-3 p-4' : 'space-y-3'}
        >
          {canCancel(detail.status) && (
            <>
              <h2 className="font-semibold text-ui-text">{L.cancelTitle}</h2>
              <input type="hidden" name="inspectionId" value={detail.id} />
              <TextBox name="reason" label={L.cancelReason} rows={2} maxLength={500} />
              <button type="submit" className="btn-outline">
                {L.cancelSubmit}
              </button>
            </>
          )}
        </AnswerForm>
      )}
    </div>
  )
}
