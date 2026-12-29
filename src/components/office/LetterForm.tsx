'use client'

import { useActionState, useState } from 'react'
import { SubmitButton } from '@/components/ui'
import { CopyLink } from '@/components/ui/CopyLink'
import { sendLetter } from '@/lib/actions/growth'

/** One prepared letter: read it, change it, send it. What was typed survives a refusal. */
export function LetterForm({
  id,
  step,
  organisation,
  to,
  subject,
  body,
}: {
  id: string
  step: number
  organisation: string
  to: string
  subject: string
  body: string
}) {
  const [draft, setDraft] = useState({ to, subject, body })
  const [result, send] = useActionState(sendLetter, null)
  const set = (field: keyof typeof draft) => (event: { target: { value: string } }) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }))

  return (
    <form action={send} className="space-y-4" aria-label={`Nachricht an ${organisation}`}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="step" value={step} />
      <div>
        <label className="label" htmlFor={`${id}-to`}>
          E-Mail-Adresse
        </label>
        <input
          id={`${id}-to`}
          name="to"
          type="email"
          required
          autoComplete="off"
          value={draft.to}
          onChange={set('to')}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor={`${id}-subject`}>
          Betreff
        </label>
        <input
          id={`${id}-subject`}
          name="subject"
          required
          maxLength={200}
          value={draft.subject}
          onChange={set('subject')}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor={`${id}-body`}>
          Text
        </label>
        <textarea
          id={`${id}-body`}
          name="body"
          required
          rows={16}
          maxLength={6000}
          value={draft.body}
          onChange={set('body')}
          className="input"
        />
      </div>
      {result && !result.ok ? (
        <p role="alert" className="alert-error">
          {result.error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton>Senden</SubmitButton>
        <CopyLink url={draft.body} label={`Text kopieren: ${organisation}`} text="Text kopieren" />
        <a
          href={`mailto:${encodeURIComponent(draft.to)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}
          className="btn-ghost"
        >
          Im eigenen Mailprogramm öffnen
        </a>
      </div>
    </form>
  )
}
