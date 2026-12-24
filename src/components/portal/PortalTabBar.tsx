'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { BottomSheet } from '@/components/layout/BottomSheet'
import { TabIcon } from '@/components/layout/TabIcon'
import {
  NAV_ICONS,
  navBadgeCount,
  portalAccountItems,
  portalSidebarItems,
  portalTabItems,
  type PortalNavBadges,
} from '@/lib/config/navigation'
import { isPortalPathActive, isPortalTabActive, portalTabMessageKey } from '@/lib/utils/portal-nav'
import { useT } from '@/lib/i18n/LocaleProvider'
import { PortalNavAccordion } from './PortalSidebar'

/**
 * The portal's mobile navigation: four pinned destinations plus a sheet of
 * collapsible groups. Language and account live in the header, not here.
 */
export function PortalTabBar({
  badges = {},
  placed = false,
}: {
  badges?: PortalNavBadges
  placed?: boolean
}) {
  const t = useT()
  // The sheet belongs to the page it was opened on: arriving anywhere closes it.
  const pathname = usePathname()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const moreOpen = openOn === pathname
  const close = () => setOpenOn(null)

  const tabItems = portalTabItems({ placed })
  const MoreIcon = NAV_ICONS.more
  const onTabPage = tabItems.some((item) => isPortalTabActive(pathname, item))
  const onAccountPage = portalAccountItems().some((item) => isPortalPathActive(pathname, item.href))
  const moreActive = moreOpen || (!onTabPage && !onAccountPage)
  // Whatever is waiting behind «Mehr» — the tab items carry their own count.
  const moreCount = portalSidebarItems({ placed })
    .filter((item) => !tabItems.some((tab) => tab.href === item.href))
    .reduce((sum, item) => sum + navBadgeCount(item, badges), 0)

  return (
    <>
      <BottomSheet
        id="portal-more-sheet"
        open={moreOpen}
        onClose={close}
        title={t('nav.moreTitle')}
        closeLabel={t('nav.closeMore')}
      >
        <PortalNavAccordion pathname={pathname} badges={badges} placed={placed} />
      </BottomSheet>

      <nav className="tab-bar lg:hidden" aria-label={t('nav.mainNavigation')}>
        {tabItems.map((item) => {
          const Icon = NAV_ICONS[item.icon]
          const active = isPortalTabActive(pathname, item)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? 'tab-item-active' : 'tab-item'}
              aria-current={active ? 'page' : undefined}
            >
              <TabIcon Icon={Icon} count={navBadgeCount(item, badges)} />
              <span className="max-w-full truncate">{t(portalTabMessageKey(item))}</span>
            </Link>
          )
        })}

        <button
          type="button"
          onClick={() => setOpenOn(moreOpen ? null : pathname)}
          className={moreActive ? 'tab-item-active' : 'tab-item'}
          aria-expanded={moreOpen}
          aria-controls="portal-more-sheet"
        >
          <TabIcon Icon={MoreIcon} count={moreCount} />
          <span>{t('nav.more')}</span>
        </button>
      </nav>
    </>
  )
}
