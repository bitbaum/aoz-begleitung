'use client'

import { useActionState } from 'react'
import { sendCvFeedback } from '@/lib/actions/readiness'

/** The answer is already written from what the CV still lacks; the coach decides. */
export function CvFeedbackForm({ residentId, prepared }: { residentId: string; prepared: string }) {
  const [state, send, pending] = useActionState(sendCvFeedback, {})
  if (state.sent)
    return (
      <p role="status" className="alert-success text-sm">
        Gesendet. Es steht jetzt im Portal beim Lebenslauf.
      </p>
    )
  return (
    <form action={send} className="space-y-3">
      <input type="hidden" name="residentId" value={residentId} />
      <label htmlFor="cv-feedback" className="label">
        Ihre Rückmeldung
      </label>
      <textarea
        id="cv-feedback"
        name="note"
        rows={7}
        maxLength={2000}
        defaultValue={prepared}
        className="input"
      />
      {state.error ? (
        <p role="alert" className="alert-error text-sm">
          {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? 'Wird gesendet …' : 'Senden'}
      </button>
    </form>
  )
}
