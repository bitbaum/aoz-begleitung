'use client'

import { useState, useTransition } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { setColleagueActive, updateColleague, type OfficeResult } from '@/lib/actions/office'
import { ASSIGNABLE_STAFF_ROLES } from '@/lib/auth/role-policy'
import { ROLE_LABELS } from '@/lib/constants'
import {
  ACCESS_LEVEL_IDS,
  ACCESS_LEVELS,
  accessLevelOf,
  type AccessLevelId,
} from '@/lib/config/access-levels'
import { deskFor } from '@/lib/config/roles'
import type { StaffRole } from '@/lib/auth/role-policy'

/** What one colleague works on and may do, and the end of their access. */
export function ColleagueForm({
  id,
  name,
  role: savedRole,
  scope,
  isSystemAdmin,
  isSelf,
  caseload,
}: {
  id: string
  name: string
  role: StaffRole
  scope: string
  isSystemAdmin: boolean
  isSelf: boolean
  /** Clients this person is responsible for today. */
  caseload: number
}) {
  const [role, setRole] = useState<StaffRole>(savedRole === 'ADMIN' ? 'BETREUUNG' : savedRole)
  const [level, setLevel] = useState<AccessLevelId>(accessLevelOf({ scope, isSystemAdmin }))
  const [result, setResult] = useState<OfficeResult | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        start(async () =>
          setResult(
            await updateColleague({
              id,
              role,
              scope: ACCESS_LEVELS[level].scope,
              isSystemAdmin: ACCESS_LEVELS[level].isSystemAdmin,
            }),
          ),
        )
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`role-${id}`}>
            Rolle
          </label>
          <select
            id={`role-${id}`}
            value={role}
            onChange={(event) => setRole(event.target.value as StaffRole)}
            className="input"
          >
            {ASSIGNABLE_STAFF_ROLES.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </select>
          <p className="mt-1 text-sm text-ui-muted">{deskFor(role).description}</p>
        </div>
        <div>
          <label className="label" htmlFor={`level-${id}`}>
            Zugang
          </label>
          {/* Nobody takes the administration away from themselves. */}
          <select
            id={`level-${id}`}
            value={level}
            onChange={(event) => setLevel(event.target.value as AccessLevelId)}
            disabled={isSelf && isSystemAdmin}
            className="input"
          >
            {ACCESS_LEVEL_IDS.map((option) => (
              <option key={option} value={option}>
                {ACCESS_LEVELS[option].label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-sm text-ui-muted">{ACCESS_LEVELS[level].hint}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className="btn-primary">
          Speichern
        </button>
        {!isSelf && (
          <ConfirmDialog
            title={`Zugang von ${name} beenden?`}
            message={
              caseload > 0
                ? `${name} ist noch für ${caseload === 1 ? 'eine Person' : `${caseload} Personen`} zuständig. Bitte übergeben Sie diese danach. Einträge in den Akten bleiben erhalten, der Zugang lässt sich wieder öffnen.`
                : 'Einträge in den Akten bleiben erhalten. Der Zugang lässt sich wieder öffnen.'
            }
            confirmLabel="Zugang beenden"
            variant="danger"
            onConfirm={async () => setResult(await setColleagueActive(id, false))}
          >
            <button type="button" className="btn-ghost text-status-error-text">
              Zugang beenden
            </button>
          </ConfirmDialog>
        )}
        <p role="status" className="text-sm text-ui-muted">
          {result?.ok ? 'Gespeichert.' : null}
        </p>
      </div>
      {result && !result.ok && (
        <p role="alert" className="alert-error">
          {result.error}
        </p>
      )}
    </form>
  )
}

/** Ends or reopens one access, where that is all there is to change. */
export function AccessButton({
  id,
  name,
  active,
}: {
  id: string
  name: string
  /** What the access is today. */
  active: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const label = active ? 'Zugang beenden' : 'Wieder öffnen'
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        aria-label={`${label}: ${name}`}
        className="btn-outline"
        onClick={() =>
          start(async () => {
            const result = await setColleagueActive(id, !active)
            setError(result.ok ? null : result.error)
          })
        }
      >
        {label}
      </button>
      {error && (
        <span role="alert" className="text-sm text-status-error-text">
          {error}
        </span>
      )}
    </span>
  )
}
