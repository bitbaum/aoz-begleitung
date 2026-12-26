import type { Metadata } from 'next'
import Link from 'next/link'
import { LOCALES } from '@/lib/i18n'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LocaleProvider } from '@/lib/i18n/LocaleProvider'
import { PortalUrlFeedback } from '@/components/portal/PortalUrlFeedback'
import { LocalizedValidity } from '@/components/forms/LocalizedValidity'
import { PortalNav, PortalTitle } from '@/components/portal/PortalNav'
import { PresenterBar } from '@/components/simulation/PresenterBar'
import { PortalSidebar } from '@/components/portal/PortalSidebar'
import { PortalTabBar } from '@/components/portal/PortalTabBar'
import { isVisiting } from '@/lib/auth/shared/session'
import { viewSwitcherAccess } from '@/lib/auth/view-switcher'
import { BRAND } from '@/lib/config/brand'
import { hasStaffSession } from '@/lib/auth'
import { getResidentCookie } from '@/lib/portal-auth'
import { db, placement as placementTable, resident as residentTable } from '@/lib/db'
import { and, eq } from 'drizzle-orm'
import { residentUnreadCount } from '@/lib/messaging/queries'
import { memberUnreadByTandem, totalUnread } from '@/lib/tandem/messages'
import { tandemWaitingForClient } from '@/lib/tandem/waiting'
import { pendingProposalCount } from '@/lib/data/opportunities'
import type { PortalNavBadges } from '@/lib/config/navigation'

/**
 * The portal names itself in the reader's language.
 *
 * This said "Bewohnerportal" — a fourth name for the portal, beside
 * `BRAND.portalName`, the translated `portalTitleKey` the nav renders, and the
 * product name the root layout appends. A Russian-speaking resident's tab read
 * "Bewohnerportal | WG Zuhause": two German words for one place, neither of
 * them the name the page itself was showing them.
 *
 * Reading the brand fixed the DUPLICATION but not the LANGUAGE: a static
 * `metadata` export is evaluated once, so the tab kept saying "Mein Bereich"
 * above a page rendered in Russian. `generateMetadata` runs per request, which
 * is what lets the title resolve through the same translator and the same
 * `portalTitleKey` the navigation already uses — one name for this place, in
 * whatever language the reader chose.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  const portalName = t(BRAND.portalTitleKey)

  return {
    title: {
      template: `%s | ${portalName}`,
      default: portalName,
    },
  }
}

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const residentCode = await getResidentCookie()
  const hasStaffAccess = await hasStaffSession()
  const visiting = await isVisiting()
  const viewAccess = viewSwitcherAccess({
    user: null,
    visiting,
    hasStaffAccess,
    hasPortalAccess: Boolean(residentCode),
    current: 'portal',
    demoEnabled: false,
  })
  const resident = residentCode
    ? await db.query.resident.findFirst({
        where: eq(residentTable.code, residentCode),
        columns: { id: true, isSimulated: true },
      })
    : null
  const [messageUnreadCount, proposalCount, activePlacement, tandemUnread, tandemWaiting] = resident
    ? await Promise.all([
        residentUnreadCount(resident.id),
        // Proposals from the team waiting for the client's answer — the
        // portal's other "somebody is waiting on you" count.
        pendingProposalCount(resident.id),
        db.query.placement.findFirst({
          where: and(
            eq(placementTable.residentId, resident.id),
            eq(placementTable.status, 'ACTIVE'),
          ),
          columns: { id: true },
        }),
        // The volunteer's messages in the client's active tandems.
        memberUnreadByTandem({
          kind: 'CLIENT',
          residentId: resident.id,
          isSimulated: resident.isSimulated,
        }).then(totalUnread),
        tandemWaitingForClient(resident.id, new Date()),
      ])
    : [0, 0, null, 0, 0]
  const badges: PortalNavBadges = {
    messages: messageUnreadCount,
    opportunities: proposalCount,
    tandem: tandemUnread + tandemWaiting,
  }
  // Same question `/portal/housing` asks before redirecting a placed client.
  const placed = Boolean(activePlacement)

  const { locale, t } = await getRequestTranslator()

  if (!residentCode) {
    return <div className="min-h-screen bg-ui-canvas text-ui-text">{children}</div>
  }

  return (
    // Bottom padding clears the fixed tab bar. `lang`/`dir` sit here for the
    // server render, and LocaleProvider mirrors them onto <html> once mounted:
    // the root layout stays static so the landing page can prerender.
    <div
      lang={locale}
      dir={LOCALES[locale].dir}
      className="flex min-h-dvh flex-col bg-ui-canvas pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-ui-text lg:pb-0"
    >
      <LocaleProvider locale={locale}>
        <PortalUrlFeedback />
        {/* Every form's "please fill in" in the reader's language, not the browser's. */}
        <LocalizedValidity />
        {resident?.isSimulated && <PresenterBar side="resident" visiting={visiting} />}
        <a href="#portal-main" className="skip-link">
          {t('nav.skipToContent')}
        </a>

        <header className="shell-topbar">
          <PortalTitle />
          <PortalNav viewAccess={viewAccess} />
        </header>

        <div className="mx-auto flex w-full max-w-[80rem] flex-1">
          <aside className="shell-rail" aria-label={t('nav.moreTitle')}>
            <div className="mb-4 px-3">
              <PortalTitle />
            </div>
            <PortalSidebar badges={badges} placed={placed} />
            <div className="mt-2">
              <PortalNav viewAccess={viewAccess} placement="rail" />
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col px-4 pt-2 sm:px-6 lg:px-10 lg:pt-10">
            <main id="portal-main" className="mx-auto w-full max-w-3xl flex-1">
              {children}
            </main>
            {/* Help and the emergency numbers end every page: one line, not a footer. */}
            <p className="mx-auto mt-10 flex w-full max-w-3xl flex-wrap items-center gap-x-4 pb-4 text-sm text-ui-muted">
              <span>{t('safety.emergency')}</span>
              <Link href="/portal/help" className="tap-target text-action hover:underline">
                {t('nav.help')}
              </Link>
            </p>
          </div>
        </div>

        <PortalTabBar badges={badges} placed={placed} />
      </LocaleProvider>
    </div>
  )
}
