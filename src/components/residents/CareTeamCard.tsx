'use client'

import { CARE_LABELS, CARE_ROLE_LABELS, CARE_ROLES, type CareRoleId } from '@/lib/config/care'
import type { AssignableStaff, CareSeat } from '@/lib/actions/care'
import { saveCareSeat } from '@/lib/actions/care'
import { AnswerForm } from '@/components/ui/AnswerForm'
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
}: CareTeamCardProps) {
  const writable = new Set(writableDomains ?? (canWrite ? CARE_ROLES : []))
  const filled = seats.filter((seat) => seat.staffName)

  return (
    <div className="card">
      <h2 className="text-lg font-semibold text-ui-text">{title}</h2>
      {subtitle && <p className="text-sm text-ui-muted mt-1 mb-4">{subtitle}</p>}

      {filled.length === 0 ? (
        <p className="mt-3 text-sm text-ui-muted">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {filled.map((seat) => (
            <li key={seat.role} className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-ui-muted">{roleLabels[seat.role]}</span>
              <span className="text-right text-sm font-medium text-ui-text">{seat.staffName}</span>
            </li>
          ))}
        </ul>
      )}

      {residentId && writable.size > 0 && (
        <details className="mt-2">
          <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center text-sm font-medium text-action [&::-webkit-details-marker]:hidden">
            {CARE_LABELS.changeSeats}
          </summary>
          <ul className="space-y-3 pt-1">
            {CARE_ROLES.filter((role) => writable.has(role)).map((role) => (
              <li key={role}>
                <AnswerForm
                  action={saveCareSeat}
                  done={CARE_LABELS.saved}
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
                    defaultValue={seats.find((item) => item.role === role)?.staffId ?? ''}
                    onChange={(event) => event.currentTarget.form?.requestSubmit()}
                  >
                    <option value="">{CARE_LABELS.unassigned}</option>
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
                </AnswerForm>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
