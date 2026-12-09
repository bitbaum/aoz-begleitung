'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ClaimLinkButton } from '@/components/admin/ClaimLinkButton'
import { ViewAsButton } from '@/components/admin/ViewAsButton'
import { HandoverForm } from '@/components/admin/HandoverForm'
import {
  ASSIGNABLE_STAFF_ROLES,
  STAFF_SCOPES,
  type StaffRole,
  type StaffScopeId,
} from '@/lib/auth/role-policy'
import { ROLE_LABELS, SCOPE_LABELS, SETTINGS_LABELS, SYSTEM_ADMIN_LABEL } from '@/lib/constants'

export interface StaffRosterRow {
  id: string
  name: string
  role: StaffRole
  scope: StaffScopeId
  isSystemAdmin: boolean
  active: boolean
  email: string | null
  hasPassword: boolean
  lastLoginFormatted: string | null
  deskDescription: string
}

interface StaffRosterManagerProps {
  staff: StaffRosterRow[]
  currentUserId: string
  canManage: boolean
}

export function StaffRosterManager({ staff, currentUserId, canManage }: StaffRosterManagerProps) {
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<string>('ALL')
  const [showInactive, setShowInactive] = useState(false)

  const activeCount = useMemo(() => staff.filter((u) => u.active).length, [staff])
  const inactiveCount = staff.length - activeCount

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return staff.filter((member) => {
      if (!showInactive && !member.active) return false
      if (roleFilter !== 'ALL' && member.role !== roleFilter) return false
      if (q) {
        const hay =
          `${member.name} ${member.email ?? ''} ${ROLE_LABELS[member.role] ?? member.role}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [staff, query, roleFilter, showInactive])

  return (
    <div className="card space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold text-ui-text">
          {SETTINGS_LABELS.teamTitle} ({activeCount} aktiv
          {inactiveCount > 0 ? `, ${inactiveCount} inaktiv` : ''})
        </h2>
        {inactiveCount > 0 && (
          <label className="inline-flex items-center gap-2 text-xs text-ui-muted cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-ui-border"
            />
            Inaktive anzeigen ({inactiveCount})
          </label>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_13rem] gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nach Name oder E-Mail suchen…"
          aria-label="Mitarbeitende suchen"
          className="input"
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Nach Rolle filtern"
          className="input"
        >
          <option value="ALL">Alle Rollen</option>
          {ASSIGNABLE_STAFF_ROLES.map((id) => (
            <option key={id} value={id}>
              {ROLE_LABELS[id] || id}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-ui-muted py-4">Keine passenden Mitarbeitenden gefunden.</p>
      ) : (
        <div className="divide-y divide-ui-border">
          {filtered.map((member) => (
            <StaffMemberRow
              key={member.id}
              member={member}
              isSelf={member.id === currentUserId}
              canManage={canManage}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function StaffMemberRow({
  member,
  isSelf,
  canManage,
}: {
  member: StaffRosterRow
  isSelf: boolean
  canManage: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(member.name)
  const [role, setRole] = useState<StaffRole>(
    (ASSIGNABLE_STAFF_ROLES as readonly string[]).includes(member.role) ? member.role : 'BETREUUNG',
  )
  const [scope, setScope] = useState<StaffScopeId>(member.scope)
  const [isSystemAdmin, setIsSystemAdmin] = useState(member.isSystemAdmin)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function patchStaff(payload: Record<string, unknown>, okText: string) {
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/staff/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string }
      if (!res.ok || !data.success) {
        setFeedback({ kind: 'err', text: data.error || 'Änderung fehlgeschlagen' })
        return
      }
      setFeedback({ kind: 'ok', text: okText })
      setEditing(false)
      router.refresh()
    } catch {
      setFeedback({ kind: 'err', text: 'Netzwerkfehler beim Speichern' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`py-3 space-y-3 ${member.active ? '' : 'opacity-70'}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-ui-text text-sm">{member.name}</p>
            {!member.active && (
              <span className="badge bg-ui-subtle text-ui-muted text-[11px]">Deaktiviert</span>
            )}
            {member.isSystemAdmin && (
              <span className="badge bg-brand-primary/10 text-brand-primary text-[11px]">
                {SYSTEM_ADMIN_LABEL}
              </span>
            )}
          </div>
          <p className="text-xs text-ui-muted">
            {ROLE_LABELS[member.role] || member.role} · {SCOPE_LABELS[member.scope] || member.scope}{' '}
            · {member.email || '—'}
          </p>
          <p className="text-xs text-ui-muted">{member.deskDescription}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <p className="text-xs text-ui-muted me-1">
            {member.lastLoginFormatted
              ? `${SETTINGS_LABELS.lastSeen} ${member.lastLoginFormatted}`
              : SETTINGS_LABELS.neverLoggedIn}
          </p>

          {canManage && member.active && !member.email && (
            <HandoverForm userId={member.id} name={member.name} />
          )}
          {canManage && member.active && !member.hasPassword && (
            <ClaimLinkButton userId={member.id} name={member.name} />
          )}
          {canManage && member.active && !isSelf && (
            <ViewAsButton userId={member.id} name={member.name} />
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditing((v) => !v)
                setFeedback(null)
              }}
              className="btn-outline text-xs min-h-[36px] px-3"
            >
              {editing ? 'Schliessen' : 'Rechte & Status'}
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <p
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={feedback.kind === 'err' ? 'alert-error text-xs' : 'alert-success text-xs'}
        >
          {feedback.text}
        </p>
      )}

      {editing && canManage && (
        <div className="rounded-md border border-ui-border bg-ui-subtle/50 p-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor={`staff-name-${member.id}`} className="label text-xs">
                Name
              </label>
              <input
                id={`staff-name-${member.id}`}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                className="input text-sm"
              />
            </div>
            <div>
              <label htmlFor={`staff-role-${member.id}`} className="label text-xs">
                Rolle
              </label>
              <select
                id={`staff-role-${member.id}`}
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="input text-sm"
              >
                {ASSIGNABLE_STAFF_ROLES.map((id) => (
                  <option key={id} value={id}>
                    {ROLE_LABELS[id] || id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`staff-scope-${member.id}`} className="label text-xs">
                Bereich
              </label>
              <select
                id={`staff-scope-${member.id}`}
                value={isSystemAdmin ? 'ALL_DOMAINS' : scope}
                disabled={isSystemAdmin}
                onChange={(e) => setScope(e.target.value as StaffScopeId)}
                className="input text-sm disabled:opacity-60"
              >
                {STAFF_SCOPES.map((id) => (
                  <option key={id} value={id}>
                    {SCOPE_LABELS[id] || id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-ui-text cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={isSystemAdmin}
                disabled={isSelf}
                onChange={(e) => setIsSystemAdmin(e.target.checked)}
                className="rounded border-ui-border"
              />
              {SYSTEM_ADMIN_LABEL} (Team & Einstellungen verwalten)
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {!isSelf && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const nextActive = !member.active
                    if (
                      !nextActive &&
                      !window.confirm(
                        `${member.name} wirklich deaktivieren? Offene Sitzungen werden beendet.`,
                      )
                    ) {
                      return
                    }
                    void patchStaff(
                      { active: nextActive },
                      nextActive ? 'Konto reaktiviert.' : 'Konto deaktiviert.',
                    )
                  }}
                  className="btn-outline text-xs min-h-[36px] px-3"
                >
                  {member.active ? 'Deaktivieren' : 'Reaktivieren'}
                </button>
              )}
              <button
                type="button"
                disabled={saving || name.trim().length < 2}
                onClick={() =>
                  void patchStaff(
                    {
                      name: name.trim(),
                      role,
                      scope: isSystemAdmin ? 'ALL_DOMAINS' : scope,
                      isSystemAdmin,
                    },
                    'Änderungen gespeichert.',
                  )
                }
                className="btn-primary text-xs min-h-[36px] px-4 disabled:opacity-50"
              >
                {saving ? 'Speichert…' : 'Speichern'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
