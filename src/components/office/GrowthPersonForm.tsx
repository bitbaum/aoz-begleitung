'use client'

import { useActionState } from 'react'
import { SubmitButton } from '@/components/ui'
import { addPerson } from '@/lib/actions/growth'
import { DESK_OPTIONS } from '@/lib/config/conversations'

/** Somebody the seller knows. A first name and what they work on are enough. */
export function GrowthPersonForm({ organisation }: { organisation: string }) {
  const [result, add] = useActionState(addPerson, null)
  return (
    <form action={add} className="grid gap-4 p-4 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="person-name">
          Name, wie Sie die Person ansprechen
        </label>
        <input
          id="person-name"
          name="contactName"
          required
          minLength={2}
          maxLength={120}
          autoComplete="off"
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor="person-desk">
          Woran arbeitet sie?
        </label>
        <select id="person-desk" name="desk" required defaultValue="" className="input">
          <option value="" disabled>
            Bitte wählen
          </option>
          {DESK_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <fieldset>
        <legend className="label">Anrede</legend>
        <div className="flex gap-5">
          {(
            [
              ['du', 'Du'],
              ['sie', 'Sie'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2 text-ui-text">
              <input type="radio" name="address" value={value} defaultChecked={value === 'du'} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="person-email">
          E-Mail (freiwillig)
        </label>
        <input id="person-email" name="email" type="email" autoComplete="off" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="person-organisation">
          Organisation
        </label>
        <input
          id="person-organisation"
          name="organisation"
          required
          maxLength={160}
          defaultValue={organisation}
          autoComplete="off"
          className="input"
        />
      </div>
      <div className="flex items-end">
        <SubmitButton>Hinzufügen</SubmitButton>
      </div>
      {result ? (
        <p
          role="status"
          className={`p-3 sm:col-span-2 ${result.ok ? 'alert-success' : 'alert-error'}`}
        >
          {result.ok ? 'Hinzugefügt. Die Einladung liegt bereit.' : result.error}
        </p>
      ) : null}
    </form>
  )
}
