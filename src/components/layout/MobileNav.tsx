'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  MEGAMENU_GROUPS,
  NAV_ICONS,
  staffTabItems,
  type MegaMenuGroup,
} from '@/lib/config/navigation'
import { BottomSheet } from '@/components/layout/BottomSheet'
import { TabIcon } from '@/components/layout/TabIcon'
import { TabLinks } from '@/components/layout/TabLinks'
import { activeItemHref } from '@/components/layout/AdminHeader'
import { UI_LABELS } from '@/lib/constants/labels'

/**
 * The staff product on a phone: an app, not a shrunken website.
 *
 * Up to four destinations under the thumb — chosen by what THIS role may open
 * (`staffTabItems`) — and «Mehr» for everything else. The account (own data,
 * settings, switching views, signing out) is the picture in the top corner,
 * the same menu as on a desktop.
 */
export function MobileNav({ groups = MEGAMENU_GROUPS }: { groups?: MegaMenuGroup[] }) {
  // The sheet belongs to the page it was opened on: arriving anywhere closes it.
  const pathname = usePathname()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  const close = () => setOpenOn(null)

  const tabs = staffTabItems(groups)
  const currentTab = activeItemHref(pathname, tabs)
  const MoreIcon = NAV_ICONS.more

  return (
    <>
      <BottomSheet
        id="staff-more-sheet"
        open={open}
        onClose={close}
        title={UI_LABELS.navigation}
        closeLabel={UI_LABELS.menuClose}
      >
        <nav aria-label={UI_LABELS.navigation}>
          {groups.map((group) => {
            // Creation shortcuts (…/new) are left out: every list carries its
            // own "+", and this sheet is for places, not verbs.
            const items =
              'items' in group ? group.items.filter((item) => !item.href.endsWith('/new')) : [group]
            const current = activeItemHref(pathname, items)
            return (
              <div key={group.label} className="mb-2">
                {'items' in group && <p className="eyebrow px-3 pb-1 pt-3">{group.label}</p>}
                {items.map((item) => {
                  const Icon = NAV_ICONS[item.icon] ?? NAV_ICONS.home
                  const active = item.href === current
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={close}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full min-h-[48px] ${active ? 'nav-item-active' : 'nav-item'}`}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {item.label}
                    </Link>
                  )
                })}
              </div>
            )
          })}
        </nav>
      </BottomSheet>

      <nav className="tab-bar lg:hidden" aria-label={UI_LABELS.mainNavigation}>
        <TabLinks tabs={tabs} currentHref={currentTab} />
        <button
          type="button"
          onClick={() => setOpenOn(pathname)}
          className={open || !currentTab ? 'tab-item-active' : 'tab-item'}
          aria-expanded={open}
          aria-controls="staff-more-sheet"
        >
          <TabIcon Icon={MoreIcon} />
          <span>{UI_LABELS.more}</span>
        </button>
      </nav>
    </>
  )
}
