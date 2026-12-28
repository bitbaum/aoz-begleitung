'use client'

import { useActionState } from 'react'
import { pasteLeads } from '@/lib/actions/leads'

/** Several advertisements at once, straight from a job alert's e-mail. */
export function PasteLeads({ usesAI }: { usesAI: boolean }) {
  const [state, paste, pending] = useActionState(pasteLeads, {})
  return (
    <form action={paste} className="mt-4 space-y-3">
      <div>
        <label htmlFor="leads-text" className="label">
          Text mit den Inseraten
        </label>
        <textarea
          id="leads-text"
          name="text"
          rows={5}
          required
          maxLength={15000}
          className="input"
          aria-describedby="leads-hint"
        />
        <p id="leads-hint" className="mt-1 text-sm text-ui-muted">
          {usesAI
            ? 'Eine KI trennt die Inserate voneinander. Bitte nichts über Personen einfügen.'
            : 'Zu jeder Stelle gehört ihr Link.'}
        </p>
      </div>
      <button type="submit" disabled={pending} className="btn-outline">
        {pending ? 'Wird gelesen …' : 'Stellen herauslesen'}
      </button>
      {state.error ? (
        <p role="alert" className="alert-error text-sm">
          {state.error}
        </p>
      ) : state.done ? (
        <p role="status" className="alert-success text-sm">
          {state.done}
        </p>
      ) : null}
    </form>
  )
}
