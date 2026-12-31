'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import {
  NAV_ICONS,
  MEGAMENU_GROUPS,
  type MegaMenuDropdownItem,
  type MegaMenuGroup,
} from '@/lib/config/navigation'
import { activeItemHref } from '@/components/layout/AdminHeader'
import { NavBadge } from '@/components/layout/NavBadge'

/**
 * The staff navigation, as a vertical panel. `visibleMegaMenuGroups` decides
 * the order and which areas start unfolded: the ones this person works in.
 *
 * WHY IT MIRRORS PortalSidebar RATHER THAN BEING ITS OWN THING. Both sides of
 * this product share one navigation vocabulary — the same `.nav-item` /
 * `.nav-item-active` definition of "where am I", the same `<details>`
 * accordion, the same 60/64 width. A staff member who also lives in a flat
 * (the product explicitly supports one login holding both roles) should not
 * have to learn two navigations.
 *
 * Other areas start folded, and open when the current page is inside.
 */
export function AdminSidebar({ groups = MEGAMENU_GROUPS }: { groups?: MegaMenuGroup[] }) {
  const pathname = usePathname()
  // One current page among the single destinations, the most specific one.
  const currentSingle = activeItemHref(
    pathname,
    groups.filter((group) => 'href' in group),
  )

  return (
    <nav aria-label="Hauptnavigation" className="scroll-fade -mx-1 flex-1 overflow-y-auto px-1">
      {groups.map((group) =>
        'items' in group ? (
          <SidebarGroup
            key={group.label}
            label={group.label}
            items={group.items}
            unfolded={group.open ?? false}
            pathname={pathname}
          />
        ) : (
          // Single destinations (Dashboard, Nachrichten) are not groups, and
          // wrapping them in a one-item accordion would be a link wearing a
          // hat — the same rule the portal nav gates with a ≥2-item check.
          <SidebarLink
            key={group.href}
            href={group.href}
            icon={group.icon}
            label={group.label}
            active={group.href === currentSingle}
            badge={group.badge}
          />
        ),
      )}
    </nav>
  )
}

function SidebarGroup({
  label,
  items,
  unfolded,
  pathname,
}: {
  label: string
  items: MegaMenuDropdownItem[]
  unfolded: boolean
  pathname: string
}) {
  const current = activeItemHref(pathname, items)
  const containsCurrent = current !== null
  const [open, setOpen] = useState(unfolded || containsCurrent)

  // Navigating into a closed group must open it, or the sidebar would show the
  // current page as belonging nowhere.
  useEffect(() => {
    if (containsCurrent) setOpen(true)
  }, [containsCurrent])

  if (items.length === 0) return null

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group mt-2 first:mt-0"
    >
      <summary className="flex items-center justify-between gap-2 min-h-[44px] px-3 cursor-pointer list-none rounded-md hover:bg-ui-subtle text-xs font-medium text-ui-muted [&::-webkit-details-marker]:hidden">
        {label}
        <ChevronDown
          className="w-4 h-4 shrink-0 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <ul className="mt-1">
        {items.map((item) => (
          <li key={item.href}>
            <SidebarLink
              href={item.href}
              icon={item.icon}
              label={item.label}
              active={item.href === current}
            />
          </li>
        ))}
      </ul>
    </details>
  )
}

function SidebarLink({
  href,
  icon,
  label,
  active,
  badge,
}: {
  href: string
  icon: string
  label: string
  active: boolean
  badge?: number | null
}) {
  const Icon = NAV_ICONS[icon] || NAV_ICONS.home
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`w-full min-h-[44px] ${active ? 'nav-item-active' : 'nav-item'}`}
    >
      <Icon className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{label}</span>
      <NavBadge count={badge} />
    </Link>
  )
}
