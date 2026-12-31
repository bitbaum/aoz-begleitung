import { Check } from 'lucide-react'
import type { StaffCapabilities } from '@/lib/auth/role-policy'
import { practisedTogether } from '@/lib/actions/readiness'
import { staffCareerAccess } from '@/lib/career/access'
import { loadCareerProfile } from '@/lib/career/data'
import { loadPreparation } from '@/lib/career/preparation'
import { cvWaits, preparedCvFeedback, readinessOf, topicOf } from '@/lib/career/readiness'
import { canWriteCareDomain } from '@/lib/config/care'
import {
  CV_SEEN,
  INTERVIEW_QUESTIONS,
  INTERVIEW_STAFF,
  questionTopic,
  READINESS_STAFF,
} from '@/lib/config/readiness'
import { formatDate } from '@/lib/utils'
import { CvFeedbackForm } from './CvFeedbackForm'

/**
 * What is there for applying and what would help next. Facts the client
 * entered, under their consent; not a verdict on whether somebody is ready.
 */
export async function ReadinessPanel({
  residentId,
  viewer,
}: {
  residentId: string
  viewer: StaffCapabilities
}) {
  const [{ profile, exists }, done] = await Promise.all([
    loadCareerProfile(residentId),
    loadPreparation(residentId),
  ])
  if (!staffCareerAccess(viewer, exists ? profile : null).profile) return null
  const steps = readinessOf(profile, done)
  const mayHelp = canWriteCareDomain(viewer, 'JOB')
  const waits = cvWaits(done)
  const seen = topicOf(done, CV_SEEN)

  return (
    <section className="card space-y-5" data-guide="readiness" aria-labelledby="readiness-title">
      <div>
        <h2 id="readiness-title" className="text-lg font-semibold text-ui-text">
          Vorbereitung auf die Arbeit
        </h2>
        <p className="text-sm text-ui-muted">
          Was schon da ist und was als Nächstes hilft. Bewerben geht auch, wenn noch etwas offen
          ist.
        </p>
      </div>
      <ul data-guide="readiness-list" className="grid gap-2 sm:grid-cols-2">
        {steps.map(({ step, done: isDone }) => (
          <li key={step} className="flex items-start gap-2 text-sm">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                isDone ? 'bg-action-soft text-action' : 'border border-ui-border-strong'
              }`}
            >
              {isDone ? <Check className="h-3.5 w-3.5" /> : null}
            </span>
            <span className={isDone ? 'text-ui-muted' : 'text-ui-text'}>
              {isDone ? READINESS_STAFF[step].done : READINESS_STAFF[step].open}
            </span>
          </li>
        ))}
      </ul>

      {exists && mayHelp ? (
        <details open={waits} data-guide="readiness-cv" className="border-t border-ui-border pt-3">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-action">
            {waits ? 'Bittet um einen Blick auf den Lebenslauf' : 'Rückmeldung zum Lebenslauf'}
          </summary>
          {seen?.note ? (
            <p className="mb-3 whitespace-pre-line text-sm text-ui-muted">
              Zuletzt am {formatDate(seen.doneAt)}: {seen.note}
            </p>
          ) : null}
          <CvFeedbackForm residentId={residentId} prepared={preparedCvFeedback(profile)} />
        </details>
      ) : null}

      <details data-guide="readiness-practice" className="border-t border-ui-border pt-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-action">
          Vorstellungsgespräch üben
        </summary>
        <ul className="divide-y divide-ui-border">
          {INTERVIEW_QUESTIONS.map((id) => {
            const topic = questionTopic(id)
            const mine = topicOf(done, topic)
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ui-text">{INTERVIEW_STAFF[id]}</p>
                  {mine?.note ? (
                    <p dir="auto" className="whitespace-pre-line text-sm text-ui-muted">
                      {mine.note}
                    </p>
                  ) : null}
                </div>
                {mine ? (
                  <span className="chip chip-success">Geübt</span>
                ) : mayHelp ? (
                  <form action={practisedTogether.bind(null, residentId, topic)}>
                    <button type="submit" className="btn-ghost">
                      Zusammen geübt
                    </button>
                  </form>
                ) : null}
              </li>
            )
          })}
        </ul>
      </details>
    </section>
  )
}
