'use client'

import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { useId, useState } from 'react'
import Link from '@/components/ui/Link'
import { ArrowLeft, Check, FlaskConical, LayoutDashboard, User } from 'lucide-react'
import { BRAND } from '@/lib/config/brand'
import { createTranslator } from '@/lib/i18n'
import { IMPERSONATION_LABELS } from '@/lib/auth/impersonation'
import { endView } from '@/lib/auth/impersonation-client'
import type { ViewSwitcherAccess } from '@/lib/auth/view-switcher'

/**
 * "Ansicht wechseln" — ONE component for the staff chrome and the portal chrome.
 *
 * It renders sections, not a menu: the caller (UserMenu, the portal account
 * menu, the mobile drawer) owns the surface and passes `onNavigate` to close it.
 * What shows is decided on the server (`viewSwitcherAccess`) and arrives as
 * `access`; this file only draws it. @see lib/auth/view-switcher.ts
 *
 * Portal words arrive through `viewLabels` (translated by the portal's own
 * dictionary); the back/demo strings are German and speak to a colleague or a
 * presenter, never to a client: a client's own session has neither flag.
 */

export interface ViewSwitcherLabels {
  heading: string
  staff: string
  portal: string
  current: string
}

const staffT = createTranslator(STAFF_LANGUAGE)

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

export function ViewSwitcher({ access, viewLabels, onNavigate }: ViewSwitcherProps) {
  const { views, back, demo } = access
  if (!views && !back && !demo) return null

  return (
    <div className="py-1 border-b border-ui-border" data-testid="view-switcher">
      {back && <BackRow />}
      {views && <Views views={views} labels={viewLabels} onNavigate={onNavigate} />}
      {demo && (
        <Link href="/demo" onClick={onNavigate} className={ROW}>
          <FlaskConical className="w-4 h-4" aria-hidden="true" />
          <span>
            <span className="block">{IMPERSONATION_LABELS.asOtherRole}</span>
            <span className="block text-xs">{IMPERSONATION_LABELS.asOtherRoleHint}</span>
          </span>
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
    }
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
