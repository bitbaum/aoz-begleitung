'use client'

import { useActionState } from 'react'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { TextBox } from '@/components/ui/TextBox'
import { askPresentationQuestion, type OfficeResult } from '@/lib/actions/office'

export function QuestionForm({ linkId }: { linkId: string }) {
  const [result, ask] = useActionState<OfficeResult | null, FormData>(
    askPresentationQuestion.bind(null, linkId),
    null,
  )
  if (result?.ok) {
    return (
      <p role="status" className="card text-lg text-ui-text">
        Danke. Ihre Frage ist angekommen.
      </p>
    )
  }
  return (
    <form action={ask} className="card space-y-4">
      <div>
        <label className="label" htmlFor="question">
          Ihre Frage
        </label>
        <TextBox id="question" name="body" required rows={4} maxLength={2000} />
      </div>
      <div>
        <label className="label" htmlFor="question-email">
          E-Mail für die Antwort
        </label>
        <input
          id="question-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="input"
        />
      </div>
      {result && !result.ok && (
        <p role="alert" className="alert-error">
          {result.error}
        </p>
      )}
      <SubmitButton>Frage senden</SubmitButton>
    </form>
  )
}
