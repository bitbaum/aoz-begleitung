'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LogOut, User } from 'lucide-react'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { NAV_ICONS, portalAccountItems } from '@/lib/config/navigation'
import { BRAND } from '@/lib/config/brand'
import { portalNavMessageKey } from '@/lib/utils/portal-nav'
import { useT } from '@/lib/i18n/LocaleProvider'
import { useDismissable } from '@/lib/hooks/useDismissable'
import { LanguageSwitcher } from './LanguageSwitcher'
import { ViewSwitcher } from '@/components/layout/ViewSwitcher'
import type { ViewSwitcherAccess } from '@/lib/auth/view-switcher'

interface PortalNavProps {
  /** Which views this account can switch between. @see lib/auth/view-switcher.ts */
  viewAccess?: ViewSwitcherAccess
}

/** The portal's own name, linking home. In the phone bar and atop the rail. */
export function PortalTitle() {
  const t = useT()
  return (
    <Link
      href="/portal"
      className="tap-target min-w-0 truncate text-lg font-semibold tracking-heading text-ui-text transition-opacity hover:opacity-70"
    >
      {t(BRAND.portalTitleKey)}
    </Link>
  )
}

/**
 * Who you are, which language you read, how you leave. Destinations are the
 * tab bar's (phone) and the rail's (desktop) business, never this one's.
 */
export function PortalNav({
  viewAccess,
  placement = 'topbar',
}: PortalNavProps & { placement?: 'topbar' | 'rail' }) {
  const t = useT()
  return (
    <div className={`flex items-center gap-1 ${placement === 'rail' ? 'justify-between' : ''}`}>
      <AccountMenu viewAccess={viewAccess} label={t('nav.accountMenu')} placement={placement} />
      <div className="flex items-center">
        <span data-guide="language">
          <LanguageSwitcher variant="compact" />
        </span>
        <ThemeToggle />
      </div>
    </div>
  )
}

function AccountMenu({
  viewAccess,
  label,
  placement,
}: {
  viewAccess?: ViewSwitcherAccess
  label: string
  placement: 'topbar' | 'rail'
}) {
  const t = useT()
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useDismissable<HTMLDivElement>(isOpen, () => setIsOpen(false))
  const accountItems = portalAccountItems()

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-[44px] items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-action-soft/70"
        aria-label={label}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <span className="avatar-sm">
          <User className="h-4 w-4" aria-hidden="true" />
        </span>
        {placement === 'rail' && <span className="text-sm font-medium">{label}</span>}
      </button>

      {isOpen && (
        <div
          className={`absolute z-50 w-64 max-w-[calc(100vw-1rem)] overlay-panel py-1 ${
            placement === 'rail' ? 'bottom-full start-0 mb-2' : 'end-0 mt-2'
          }`}
        >
          {viewAccess && (
            <ViewSwitcher
              access={viewAccess}
              viewLabels={{
                heading: t('nav.views'),
                staff: t('nav.viewStaff'),
                portal: t(BRAND.portalTitleKey),
                current: t('nav.viewCurrent'),
              }}
              onNavigate={() => setIsOpen(false)}
            />
          )}
          {accountItems.map((item) => {
            const Icon = NAV_ICONS[item.icon]
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className="w-full px-4 py-3 text-start text-sm text-ui-muted hover:text-ui-text hover:bg-ui-subtle flex items-center gap-2 min-h-[44px]"
                aria-current={pathname === item.href ? 'page' : undefined}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {t(portalNavMessageKey(item))}
              </Link>
            )
          })}

          {!viewAccess?.back && (
            <form action="/api/portal/logout" method="POST">
              <button
                type="submit"
                className="w-full px-4 py-3 text-start text-sm text-ui-muted hover:text-ui-text hover:bg-ui-subtle flex items-center gap-2 min-h-[44px]"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                {t('nav.logout')}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
