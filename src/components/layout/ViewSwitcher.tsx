'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Eye,
  FlaskConical,
  LayoutDashboard,
  User,
} from 'lucide-react'
import { ROLE_LABELS } from '@/lib/constants/labels'
import { BRAND } from '@/lib/config/brand'
import { createTranslator } from '@/lib/i18n'
import { IMPERSONATION_LABELS } from '@/lib/auth/impersonation'
import { endView, loadColleagues, startView } from '@/lib/auth/impersonation-client'
import {
  COLLEAGUE_ROLE_ORDER,
  type Colleague,
  type ViewSwitcherAccess,
} from '@/lib/auth/view-switcher'

/**
 * "Ansicht wechseln" — ONE component for the staff chrome and the portal chrome.
 *
 * It renders sections, not a menu: the caller (UserMenu, the portal account
 * menu, the mobile drawer) owns the surface and passes `onNavigate` to close it.
 * What shows is decided on the server (`viewSwitcherAccess`) and arrives as
 * `access`; this file only draws it. @see lib/auth/view-switcher.ts
 *
 * Portal words arrive through `viewLabels` (translated by the portal's own
 * dictionary); the colleague/back/demo strings are staff-only German and never
 * rendered on the portal, where those flags are always false.
 */

export interface ViewSwitcherLabels {
  heading: string
  staff: string
  portal: string
  current: string
}

const staffT = createTranslator('de')

/** The staff chrome is German by decision; the portal passes its own translations. */
export const STAFF_VIEW_LABELS: ViewSwitcherLabels = {
  heading: IMPERSONATION_LABELS.viewsHeading,
  staff: IMPERSONATION_LABELS.viewStaff,
  portal: staffT(BRAND.portalTitleKey),
  current: IMPERSONATION_LABELS.current,
}

interface ViewSwitcherProps {
  access: ViewSwitcherAccess
  viewLabels: ViewSwitcherLabels
  onNavigate?: () => void
}

/** 44px touch target, thumb-sized on phones, same look as the other menu rows. */
const ROW =
  'w-full px-4 py-3 text-start text-sm text-ui-muted hover:text-ui-text hover:bg-ui-subtle flex items-center gap-2 min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed'

/** A list this long gets a search box. */
const SEARCH_THRESHOLD = 8

export function ViewSwitcher({ access, viewLabels, onNavigate }: ViewSwitcherProps) {
  const { views, colleagues, back, demo } = access
  if (!views && !colleagues && !back && !demo) return null

  return (
    <div className="py-1 border-b border-ui-border" data-testid="view-switcher">
      {back && <BackRow />}
      {views && <Views views={views} labels={viewLabels} onNavigate={onNavigate} />}
      {colleagues && <ColleagueList />}
      {demo && (
        <Link href="/demo" onClick={onNavigate} className={ROW}>
          <FlaskConical className="w-4 h-4" aria-hidden="true" />
          {IMPERSONATION_LABELS.demoPersons}
        </Link>
      )}
    </div>
  )
}

function Views({
  views,
  labels,
  onNavigate,
}: {
  views: NonNullable<ViewSwitcherAccess['views']>
  labels: ViewSwitcherLabels
  onNavigate?: () => void
}) {
  const headingId = useId()
  const entries = [
    { kind: 'staff' as const, href: '/', label: labels.staff, Icon: LayoutDashboard },
    { kind: 'portal' as const, href: '/portal', label: labels.portal, Icon: User },
  ].filter((entry) => views[entry.kind])

  return (
    <div role="group" aria-labelledby={headingId}>
      <p id={headingId} className="eyebrow px-4 pt-2 pb-1">
        {labels.heading}
      </p>
      {entries.map(({ kind, href, label, Icon }) => {
        const isCurrent = views.current === kind
        return (
          <Link
            key={kind}
            href={href}
            onClick={onNavigate}
            aria-current={isCurrent ? 'true' : undefined}
            className={`${ROW} ${isCurrent ? 'text-ui-text font-medium' : ''}`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span className="flex-1">{label}</span>
            {isCurrent && (
              <span className="inline-flex items-center gap-1 text-xs text-action">
                <Check className="w-3 h-3" aria-hidden="true" />
                {labels.current}
              </span>
            )}
          </Link>
        )
      })}
    </div>
  )
}

function BackRow() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function leave() {
    setBusy(true)
    setError(null)
    const failure = await endView()
    if (failure) {
      setError(failure)
      setBusy(false)
      return
    }
    // Hard navigation: every server component was rendered for the colleague.
    window.location.assign('/')
  }

  return (
    <>
      <button type="button" onClick={leave} disabled={busy} className={`${ROW} text-action`}>
        <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
        {IMPERSONATION_LABELS.exit}
      </button>
      {error && (
        <p className="px-4 pb-2 text-xs text-status-error-text" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

function ColleagueList() {
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [people, setPeople] = useState<Colleague[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function toggle() {
    const next = !open
    setOpen(next)
    if (next && people === null) {
      const loaded = await loadColleagues()
      setFailed(loaded === null)
      setPeople(loaded ?? [])
    }
  }

  async function view(person: Colleague) {
    setBusyId(person.id)
    setError(null)
    const failure = await startView(person.id)
    if (failure) {
      setError(failure)
      setBusyId(null)
      return
    }
    window.location.assign('/')
  }

  const needle = query.trim().toLocaleLowerCase('de')
  const searching = needle.length > 0
  const list = people ?? []

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={ROW}
      >
        <Eye className="w-4 h-4" aria-hidden="true" />
        <span className="flex-1">{IMPERSONATION_LABELS.viewAsColleague}</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="max-h-72 overflow-y-auto border-t border-ui-border"
      >
        {open && people === null && (
          <p className="px-4 py-3 text-xs text-ui-muted" role="status">
            …
          </p>
        )}
        {open && failed && (
          <p className="px-4 py-3 text-xs text-status-error-text" role="alert">
            {IMPERSONATION_LABELS.loadFailed}
          </p>
        )}
        {open && people !== null && !failed && (
          <>
            {list.length > SEARCH_THRESHOLD && (
              <div className="px-3 py-2">
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label={IMPERSONATION_LABELS.searchColleagues}
                  placeholder={IMPERSONATION_LABELS.searchColleagues}
                  className="input w-full min-h-[44px]"
                />
              </div>
            )}
            {COLLEAGUE_ROLE_ORDER.map((role) => {
              const inRole = list.filter((person) => person.role === role)
              const shown = searching
                ? inRole.filter((person) => person.name.toLocaleLowerCase('de').includes(needle))
                : inRole
              if (searching && shown.length === 0) return null
              const label = ROLE_LABELS[role] ?? role
              return (
                <div key={role} role="group" aria-label={label}>
                  <p className="eyebrow px-4 pt-2 pb-1">{label}</p>
                  {shown.length === 0 ? (
                    <p aria-disabled="true" className="px-4 py-2 text-sm text-ui-muted opacity-60">
                      {IMPERSONATION_LABELS.nobodyListed}
                    </p>
                  ) : (
                    shown.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => view(person)}
                        disabled={busyId !== null}
                        className={ROW}
                      >
                        {person.name}
                      </button>
                    ))
                  )}
                </div>
              )
            })}
            {error && (
              <p className="px-4 py-2 text-xs text-status-error-text" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
