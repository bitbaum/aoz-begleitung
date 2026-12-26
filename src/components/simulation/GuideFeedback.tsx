'use client'

import { useState } from 'react'

const ANSWERS = [
  { value: 'yes', label: 'Ja' },
  { value: 'partly', label: 'Zum Teil' },
  { value: 'no', label: 'Nein' },
] as const

/** One question at the end of a walkthrough. The answer reaches whoever sent the demo. */
export function GuideFeedback({ role }: { role: string }) {
  const [answer, setAnswer] = useState<string | null>(null)
  const [state, setState] = useState<'open' | 'sending' | 'sent' | 'failed'>('open')

  async function send(form: FormData) {
    setState('sending')
    const response = await fetch('/api/demo/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ role, answer, text: String(form.get('text') ?? '') }),
    }).catch(() => null)
    setState(response?.ok ? 'sent' : 'failed')
  }

  if (state === 'sent') {
    return (
      <p role="status" className="text-ui-text">
        Danke. Ihre Antwort ist angekommen.
      </p>
    )
  }

  return (
    <form action={send} className="space-y-3">
      <fieldset>
        <legend className="mb-2 font-medium text-ui-text">Würde Ihnen das im Alltag helfen?</legend>
        <div className="grid grid-cols-3 gap-2">
          {ANSWERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={answer === value}
              onClick={() => setAnswer(value)}
              className={answer === value ? 'btn-primary px-2' : 'btn-outline px-2'}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      {answer && (
        <>
          <label className="block">
            <span className="label">Was fehlt Ihnen noch? (freiwillig)</span>
            <textarea name="text" rows={2} maxLength={1000} className="input" />
          </label>
          {state === 'failed' && (
            <p role="alert" className="text-sm text-status-error">
              Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.
            </p>
          )}
          <button type="submit" disabled={state === 'sending'} className="btn-primary w-full">
            Antwort senden
          </button>
          <p className="text-xs text-ui-muted">
            Geht ohne Ihren Namen an die Person, von der die Demo kommt.
          </p>
        </>
      )}
    </form>
  )
}
