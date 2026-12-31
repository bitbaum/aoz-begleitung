'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from '@/components/ui/Link'
import { ChevronDown, LogOut } from 'lucide-react'
import { ROLE_LABELS, UI_LABELS } from '@/lib/constants/labels'
import { SYSTEM_LINKS, NAV_ICONS, type NavItem } from '@/lib/config/navigation'
import { useDismissable } from '@/lib/hooks/useDismissable'
import { STAFF_VIEW_LABELS, ViewSwitcher } from '@/components/layout/ViewSwitcher'
import type { ViewSwitcherAccess } from '@/lib/auth/view-switcher'

interface UserMenuProps {
  user: {
    name: string
    email: string
    role: string
  }
  /** The one line naming this role's work. @see lib/config/roles.ts */
  /** What to call them when the role alone would mislead (an administrator). */
  roleLabel?: string
  deskDescription?: string
  /** Which views this account can switch between. @see lib/auth/view-switcher.ts */
  viewAccess?: ViewSwitcherAccess
  systemLinks?: NavItem[]
  /** `rail`: at the foot of the desktop rail, name shown, opening upward. */
  position?: 'topbar' | 'rail'
}

export function UserMenu({
  user,
  roleLabel,
  deskDescription,
  viewAccess,
  systemLinks = SYSTEM_LINKS,
  position = 'topbar',
}: UserMenuProps) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const menuRef = useDismissable<HTMLDivElement>(isOpen, () => setIsOpen(false))

  async function handleLogout() {
    setIsLoggingOut(true)
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      // A /demo persona is sent back to /demo; everybody else to sign-in.
      const body = (await response?.json?.().catch(() => null)) as { next?: string } | null
      router.push(body?.next === '/demo' ? '/demo' : '/login')
      router.refresh()
    } catch {
      setIsLoggingOut(false)
    }
  }

  const initials = user.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

  const inRail = position === 'rail'

  return (
    <div ref={menuRef} className={`relative ${inRail ? 'min-w-0 flex-1' : ''}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-start transition-colors hover:bg-action-soft/70 min-h-[44px]"
        aria-label={UI_LABELS.userMenu}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <span className="avatar-sm">{initials}</span>
        {inRail && (
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ui-text">
            {user.name}
          </span>
        )}
        <ChevronDown className="w-4 h-4 text-ui-muted" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          className={`absolute z-50 max-h-[70dvh] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto overlay-panel py-1 ${
            inRail ? 'bottom-full start-0 mb-2' : 'end-0 mt-2'
          }`}
        >
          {/* User identity panel */}
          <div className="px-4 py-3 border-b border-ui-border">
            <p className="text-sm font-medium text-ui-text">{user.name}</p>
            {user.email && <p className="text-xs text-ui-muted truncate">{user.email}</p>}
            <p className="text-xs text-action mt-1">
              {roleLabel ?? ROLE_LABELS[user.role] ?? user.role}
            </p>
            {deskDescription && <p className="text-xs text-ui-muted mt-1">{deskDescription}</p>}
          </div>

          {viewAccess && (
            <ViewSwitcher
              access={viewAccess}
              viewLabels={STAFF_VIEW_LABELS}
              onNavigate={() => setIsOpen(false)}
            />
          )}

          {/* System destinations — SSOT in lib/config/navigation (SYSTEM_LINKS),
              shared with the mobile drawer's bottom section. */}
          <div className="py-1 border-b border-ui-border">
            {systemLinks.map((item) => {
              const Icon = NAV_ICONS[item.icon]
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  className="w-full px-4 py-3 text-left text-sm text-ui-muted hover:text-ui-text hover:bg-ui-subtle flex items-center gap-2 min-h-[44px]"
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {item.label}
                </Link>
              )
            })}
          </div>

          {!viewAccess?.back && (
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="w-full px-4 py-3 text-left text-sm text-ui-muted hover:text-ui-text hover:bg-ui-subtle disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 min-h-[44px]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              {isLoggingOut ? UI_LABELS.loggingOut : UI_LABELS.logout}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
