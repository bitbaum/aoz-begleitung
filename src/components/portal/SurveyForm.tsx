'use client'

/**
 * The questions of one anonymous survey, answered once.
 *
 * Copy arrives translated from the server; this component imports no label
 * map. One column, every choice a full-width row of at least 44px, logical
 * spacing only — it is read on a phone, often in Arabic.
 *
 * The `<form>` lives here, inside the component that holds the values, and the
 * action RETURNS its refusal: a rejected submit (nothing answered, a network
 * hiccup) leaves every answer where the person put it.
 */

import { useActionState } from 'react'
import Link from 'next/link'
import {
  submitSurveyResponse,
  type SurveySubmitError,
  type SurveySubmitState,
} from '@/lib/actions/survey-responses'
import { QuestionFields, type RenderedQuestion } from '@/components/surveys/QuestionFields'

export type { RenderedQuestion }

export interface SurveyFormLabels {
  textHint: string
  otherPlaceholder: string
  submit: string
  sending: string
  thanksTitle: string
  thanksBody: string
  backHome: string
  errors: Record<SurveySubmitError, string>
}

export function SurveyForm({
  surveyId,
  questions,
  labels,
}: {
  surveyId: string
  questions: RenderedQuestion[]
  labels: SurveyFormLabels
}) {
  const [state, formAction, pending] = useActionState<SurveySubmitState, FormData>(
    submitSurveyResponse,
    {},
  )

  if (state.ok) {
    return (
      <div className="alert-success space-y-3" role="status">
        <p className="font-semibold">{labels.thanksTitle}</p>
        <p>{labels.thanksBody}</p>
        <Link href="/portal" className="btn-outline w-full sm:w-auto">
          {labels.backHome}
        </Link>
      </div>
    )
  }

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="surveyId" value={surveyId} />
      <QuestionFields
        questions={questions}
        labels={{ textHint: labels.textHint, otherPlaceholder: labels.otherPlaceholder }}
      />

      {state.error && (
        <p className="alert-error" role="alert">
          {labels.errors[state.error]}
        </p>
      )}

      <button type="submit" className="btn-secondary w-full sm:w-auto" disabled={pending}>
        {pending ? labels.sending : labels.submit}
      </button>
    </form>
  )
}
