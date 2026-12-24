'use client'

import { usePathname } from 'next/navigation'
import { activeItemHref } from '@/components/layout/AdminHeader'
import { AdminSidebar } from '@/components/layout/AdminSidebar'
import { TabLinks } from '@/components/layout/TabLinks'
import { volunteerNav } from '@/lib/config/navigation'

/**
 * The volunteer's few places: a rail on a desktop, the bar under the thumb on
 * a phone. The same parts as the staff side, with no way into it.
 */
export function VolunteerRail({ unread }: { unread: number }) {
  return (
    <AdminSidebar
      groups={volunteerNav(unread).map(({ shortLabel: _short, ...item }) => ({
        ...item,
      }))}
    />
  )
}

export function VolunteerTabBar({ unread }: { unread: number }) {
  const pathname = usePathname()
  const tabs = volunteerNav(unread)
  return (
    <nav className="tab-bar lg:hidden" aria-label="Hauptnavigation">
      <TabLinks tabs={tabs} currentHref={activeItemHref(pathname, tabs)} />
    </nav>
  )
}
