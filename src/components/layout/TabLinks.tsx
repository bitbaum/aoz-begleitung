import Link from '@/components/ui/Link'
import { TabIcon } from '@/components/layout/TabIcon'
import { NAV_ICONS, type StaffTabItem } from '@/lib/config/navigation'

/** The destinations of a phone bar (`.tab-bar`), for staff and volunteers. */
export function TabLinks({
  tabs,
  currentHref,
}: {
  tabs: readonly StaffTabItem[]
  currentHref: string | null
}) {
  return tabs.map((tab) => {
    const active = tab.href === currentHref
    return (
      <Link
        key={tab.href}
        href={tab.href}
        aria-current={active ? 'page' : undefined}
        className={active ? 'tab-item-active' : 'tab-item'}
      >
        <TabIcon Icon={NAV_ICONS[tab.icon] ?? NAV_ICONS.home} count={tab.badge} />
        <span className="max-w-full truncate">{tab.shortLabel}</span>
      </Link>
    )
  })
}
