'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import {
  NAV_ICONS,
  PORTAL_SIDEBAR_GROUPS,
  PORTAL_SIDEBAR_PINNED,
  portalSidebarItems,
  navBadgeCount,
  type PortalNavBadges,
  type PortalNavGroup,
  type PortalNavItem,
} from '@/lib/config/navigation'
import { isPortalPathActive, portalNavHintKey, portalNavMessageKey } from '@/lib/utils/portal-nav'
import { useT } from '@/lib/i18n/LocaleProvider'
import type { MessageKey } from '@/lib/i18n'
import { NavCount } from '@/components/layout/NavBadge'

/**
 * Collapsible groups for the desktop sidebar and the mobile "Mehr" sheet.
 *
 * The open group is the one that contains the current page; the others start
 * closed so a resident is not staring at fourteen labels at once.
 */
export function PortalNavAccordion({
  pathname,
  badges = {},
  placed = false,
}: {
  pathname: string
  badges?: PortalNavBadges
  placed?: boolean
}) {
  const t = useT()
  const items = portalSidebarItems({ placed })
  const pinned = items.filter((item) => PORTAL_SIDEBAR_PINNED.includes(item.href))
  const grouped = items.filter((item) => !PORTAL_SIDEBAR_PINNED.includes(item.href))

  return (
    <nav aria-label={t('nav.moreTitle')}>
      {/* The way back to the overview must not depend on which accordion
          happens to be open. */}
      {pinned.map((item) => (
        <GroupLink
          key={item.href}
          item={item}
          active={isPortalPathActive(pathname, item.href)}
          badges={badges}
        />
      ))}

      {PORTAL_SIDEBAR_GROUPS.map((group) => (
        <NavGroup
          key={group}
          group={group}
          pathname={pathname}
          items={grouped}
          heading={t(`navGroup.${group}` as MessageKey)}
          badges={badges}
        />
      ))}
    </nav>
  )
}

function NavGroup({
  group,
  pathname,
  items,
  heading,
  badges,
}: {
  group: PortalNavGroup
  pathname: string
  items: PortalNavItem[]
  heading: string
  badges: PortalNavBadges
}) {
  const grouped = items.filter((item) => item.group === group)
  const containsCurrent = grouped.some((item) => isPortalPathActive(pathname, item.href))
  const [open, setOpen] = useState(containsCurrent)

  useEffect(() => {
    if (containsCurrent) setOpen(true)
  }, [containsCurrent])

  if (grouped.length === 0) return null

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group mt-2 first:mt-0"
    >
      <summary className="flex items-center justify-between gap-2 min-h-[44px] px-3 cursor-pointer list-none rounded-md hover:bg-ui-subtle text-xs font-semibold text-ui-muted [&::-webkit-details-marker]:hidden">
        {heading}
        <ChevronDown
          className="w-4 h-4 shrink-0 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <ul className="mt-1">
        {grouped.map((item) => (
          <li key={item.href}>
            <GroupLink
              item={item}
              active={isPortalPathActive(pathname, item.href)}
              badges={badges}
            />
          </li>
        ))}
      </ul>
    </details>
  )
}

function GroupLink({
  item,
  active,
  badges,
}: {
  item: PortalNavItem
  active: boolean
  badges: PortalNavBadges
}) {
  const t = useT()
  const Icon = NAV_ICONS[item.icon]
  const count = navBadgeCount(item, badges)
  const hint = portalNavHintKey(item)
  return (
    <Link
      href={item.href}
      className={`w-full min-h-[44px] ${active ? 'nav-item-active' : 'nav-item'}`}
      aria-current={active ? 'page' : undefined}
    >
      <Icon className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
      <span className="flex min-w-0 flex-col py-1">
        <span className="flex items-center gap-2">
          <span>{t(portalNavMessageKey(item))}</span>
          {count > 0 && <NavCount count={count} />}
        </span>
        {hint && (
          <span className="whitespace-normal text-xs font-normal text-ui-muted">{t(hint)}</span>
        )}
      </span>
    </Link>
  )
}

export function PortalSidebar({
  badges = {},
  placed = false,
}: {
  badges?: PortalNavBadges
  placed?: boolean
}) {
  const pathname = usePathname()

  return (
    <div className="scroll-fade -mx-1 flex-1 overflow-y-auto px-1">
      <PortalNavAccordion pathname={pathname} badges={badges} placed={placed} />
    </div>
  )
}
