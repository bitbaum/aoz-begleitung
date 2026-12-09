'use client'

import { useState, useTransition } from 'react'
import { CARE_LABELS, CARE_ROLE_LABELS, CARE_ROLES, type CareRoleId } from '@/lib/config/care'
import type { AssignableStaff, CareSeat } from '@/lib/actions/care'
import { saveCareSeat } from '@/lib/actions/care'
import { canStaffWorkDomain } from '@/lib/config/care'

interface CareTeamCardProps {
  residentId?: string
  seats: CareSeat[]
  staffOptions?: AssignableStaff[]
  canWrite?: boolean
  writableDomains?: CareRoleId[]
  title: string
  subtitle?: string
  empty: string
  roleLabels?: Record<CareRoleId, string>
  unassignedLabel?: string
}

export function CareTeamCard({
  residentId,
  seats,
  staffOptions = [],
  canWrite = false,
  writableDomains,
  title,
  subtitle,
  empty,
  roleLabels = CARE_ROLE_LABELS,
  unassignedLabel = CARE_LABELS.unassigned,
}: CareTeamCardProps) {
  const [isPending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const writable = new Set(writableDomains ?? (canWrite ? CARE_ROLES : []))
  const filled = seats.filter((seat) => seat.staffName)

  function submitSeat(formData: FormData): void {
    setFeedback(null)
    startTransition(async () => {
      const result = await saveCareSeat(formData)
      if (!result.success) {
        setFeedback({ kind: 'err', text: result.error || 'Zuweisung fehlgeschlagen' })
        return
      }
      setFeedback({ kind: 'ok', text: 'Zuweisung gespeichert.' })
    })
  }

  return (
    <div className="card">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-ui-text">{title}</h2>
        {isPending && <span className="text-xs text-ui-muted">Speichert…</span>}
      </div>
      {subtitle && <p className="text-sm text-ui-muted mt-1 mb-4">{subtitle}</p>}
      {feedback && (
        <p
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`mb-3 text-xs ${feedback.kind === 'err' ? 'alert-error' : 'alert-success'}`}
        >
          {feedback.text}
        </p>
      )}

      {residentId && writable.size > 0 ? (
        <ul className="space-y-3">
          {CARE_ROLES.map((role) => {
            const seat = seats.find((item) => item.role === role)
            if (!writable.has(role)) {
              return (
                <li key={role} className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-ui-muted">{roleLabels[role]}</span>
                  <span className="text-sm font-medium text-ui-text">
                    {seat?.staffName || unassignedLabel}
                  </span>
                </li>
              )
            }
            return (
              <li key={role}>
                <form
                  action={submitSeat}
                  className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-2 items-center"
                >
                  <input type="hidden" name="residentId" value={residentId} />
                  <input type="hidden" name="role" value={role} />
                  <label htmlFor={`care-${role}`} className="text-sm font-medium text-ui-text">
                    {roleLabels[role]}
                  </label>
                  <select
                    id={`care-${role}`}
                    name="staffId"
                    className="input"
                    disabled={isPending}
                    defaultValue={seat?.staffId ?? ''}
                    onChange={(event) => event.currentTarget.form?.requestSubmit()}
                  >
                    <option value="">{unassignedLabel}</option>
                    {/* Only people who could actually work THIS seat. The list
                        used to be every active account for every seat, so
                        Liegenschaften — a role with no care domain at all —
                        was offered as a Jobcoach. @see config/care.ts */}
                    {staffOptions
                      .filter((person) => canStaffWorkDomain(person, role))
                      .map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.name}
                        </option>
                      ))}
                  </select>
                </form>
              </li>
            )
          })}
        </ul>
      ) : filled.length === 0 ? (
        <p className="text-sm text-ui-muted mt-3">{empty}</p>
      ) : (
        <ul className="space-y-3 mt-3">
          {seats.map((seat) => (
            <li key={seat.role} className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-ui-muted">{roleLabels[seat.role]}</span>
              <span className="text-sm font-medium text-ui-text">
                {seat.staffName || unassignedLabel}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
