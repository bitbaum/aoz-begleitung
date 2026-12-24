'use client'

import { BRAND } from '@/lib/config/brand'
import { useActionState, useState } from 'react'
import { TextBox } from '@/components/ui/TextBox'
import { saveDirectoryEntry, type DirectoryFormState } from '@/lib/actions/directory'
import {
  COMMUNITY_LANGUAGES,
  COMMUNITY_LANGUAGE_ENDONYMS,
  DIRECTORY_ATTRIBUTE_LABELS,
  DIRECTORY_KINDS,
} from '@/lib/config/directory'

/** Staff form for one directory entry (German, staff side). */
export interface DirectoryEntryFormValues {
  id: string
  kind: string
  name: string
  address: string | null
  town: string | null
  phone: string | null
  email: string | null
  website: string | null
  openingHours: string | null
  languages: string[]
  attributes: Record<string, boolean>
  staffNote: string | null
}

const EMPTY: DirectoryFormState = {}

function attributeKeys(kind: string): string[] {
  const found = DIRECTORY_KINDS.find((k) => k.id === kind)
  return found ? Object.keys(found.attributes.shape) : []
}

export function DirectoryEntryForm({ entry }: { entry?: DirectoryEntryFormValues }) {
  const [state, action, pending] = useActionState(saveDirectoryEntry, EMPTY)
  const [kind, setKind] = useState(entry?.kind ?? 'DOCTOR')
  const error = (field: string) => state.fieldErrors?.[field]?.[0]

  return (
    <form action={action} className="card space-y-4">
      {entry ? <input type="hidden" name="id" value={entry.id} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Art</span>
          <select
            name="kind"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            className="input"
          >
            {DIRECTORY_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Name</span>
          <input
            name="name"
            defaultValue={entry?.name}
            required
            maxLength={160}
            className="input"
          />
          {error('name') ? (
            <span className="text-xs text-status-error-text">{error('name')}</span>
          ) : null}
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Adresse</span>
          <input
            name="address"
            defaultValue={entry?.address ?? ''}
            maxLength={200}
            className="input"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Ort</span>
          <input name="town" defaultValue={entry?.town ?? ''} maxLength={80} className="input" />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Telefon</span>
          <input name="phone" defaultValue={entry?.phone ?? ''} maxLength={40} className="input" />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">E-Mail</span>
          <input
            name="email"
            type="email"
            defaultValue={entry?.email ?? ''}
            maxLength={160}
            className="input"
          />
          {error('email') ? (
            <span className="text-xs text-status-error-text">{error('email')}</span>
          ) : null}
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Webseite</span>
          <input
            name="website"
            type="url"
            defaultValue={entry?.website ?? ''}
            maxLength={300}
            className="input"
          />
          {error('website') ? (
            <span className="text-xs text-status-error-text">{error('website')}</span>
          ) : null}
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Öffnungszeiten</span>
          <input
            name="openingHours"
            defaultValue={entry?.openingHours ?? ''}
            maxLength={300}
            placeholder="Mo–Fr 8–12, 13.30–17"
            className="input"
          />
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ui-text">Gesprochene Sprachen</legend>
        <div className="flex flex-wrap gap-3">
          {COMMUNITY_LANGUAGES.map((code) => (
            <label key={code} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="languages"
                value={code}
                defaultChecked={entry?.languages.includes(code) ?? false}
                className="h-4 w-4 accent-action"
              />
              {COMMUNITY_LANGUAGE_ENDONYMS[code]}
            </label>
          ))}
        </div>
      </fieldset>

      {attributeKeys(kind).length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ui-text">Angaben</legend>
          {attributeKeys(kind).map((key) => (
            <label key={`${kind}-${key}`} className="flex min-h-[44px] items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="attributes"
                value={key}
                defaultChecked={entry?.kind === kind && entry.attributes[key] === true}
                className="h-4 w-4 accent-action"
              />
              {DIRECTORY_ATTRIBUTE_LABELS[key] ?? key}
            </label>
          ))}
        </fieldset>
      ) : null}

      <TextBox
        label={`Notiz für Mitarbeitende (nie für ${BRAND.clientTermPlural} sichtbar)`}
        name="staffNote"
        defaultValue={entry?.staffNote ?? ''}
        maxLength={1000}
        rows={2}
      />

      {state.error ? <p className="text-sm text-status-error-text">{state.error}</p> : null}
      {state.ok ? <p className="text-sm text-status-success-text">Gespeichert.</p> : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        Speichern
      </button>
    </form>
  )
}
