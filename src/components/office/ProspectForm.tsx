'use client'

import { useActionState } from 'react'
import { SubmitButton } from '@/components/ui'
import { addProspect } from '@/lib/actions/growth'

const FIELDS = [
  { name: 'organisation', label: 'Organisation', required: true, type: 'text' },
  { name: 'contactRole', label: 'Rolle der Person', required: true, type: 'text' },
  { name: 'contactName', label: 'Anrede und Name, wenn bekannt', required: false, type: 'text' },
  { name: 'email', label: 'E-Mail, wenn bekannt', required: false, type: 'email' },
  { name: 'why', label: 'Warum diese Organisation?', required: false, type: 'text' },
] as const

export function ProspectForm() {
  const [result, add] = useActionState(addProspect, null)
  return (
    <form action={add} className="grid gap-4 p-4 sm:grid-cols-2">
      {FIELDS.map((field) => (
        <div key={field.name}>
          <label className="label" htmlFor={`prospect-${field.name}`}>
            {field.label}
          </label>
          <input
            id={`prospect-${field.name}`}
            name={field.name}
            type={field.type}
            required={field.required}
            autoComplete="off"
            className="input"
          />
        </div>
      ))}
      <div className="flex items-end">
        <SubmitButton>Hinzufügen</SubmitButton>
      </div>
      {result ? (
        <p role="status" className={`sm:col-span-2 ${result.ok ? 'alert-success' : 'alert-error'}`}>
          {result.ok ? 'Hinzugefügt. Die erste Nachricht liegt oben bereit.' : result.error}
        </p>
      ) : null}
    </form>
  )
}
