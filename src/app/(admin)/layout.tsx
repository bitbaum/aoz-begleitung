import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { NextBar } from '@/components/next/NextBar'
import { MobileNav } from '@/components/layout/MobileNav'
import { AdminUrlFeedback } from '@/components/admin/AdminUrlFeedback'
import { UserMenu } from '@/components/layout/UserMenu'
import { AdminSidebar } from '@/components/layout/AdminSidebar'
import { Logo } from '@/components/ui/Logo'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { APP_LABELS, ROLE_LABELS } from '@/lib/constants/labels'
import { ImpersonationBanner } from '@/components/layout/ImpersonationBanner'
import { PresenterBar } from '@/components/simulation/PresenterBar'
import { presenterRoleOf } from '@/lib/simulation/presenter'
import { getCurrentUser, getCurrentVolunteer } from '@/lib/auth'
import { TANDEM_VOLUNTEER_HOME } from '@/lib/config/tandem'
import { hasResidentSession } from '@/lib/portal-auth'
import { ACCESS_LEVELS } from '@/lib/config/access-levels'
import { CONTRACTOR_ROLE, hasPermission } from '@/lib/auth/role-policy'
import { LINKED_PERMISSIONS } from '@/lib/auth/page-permissions'
import { LinkAccess } from '@/components/ui/Link'
import { deskFor } from '@/lib/config/roles'
import { visibleMegaMenuGroups, visibleSystemLinks, withInboxBadge } from '@/lib/config/navigation'
import { waitingBadgeCount } from '@/lib/inbox/waiting'
import { isVisiting } from '@/lib/auth/shared/session'
import { viewSwitcherAccess } from '@/lib/auth/view-switcher'
import { demoEnabled } from '@/lib/simulation/demo-ticket'

export const metadata: Metadata = {
  title: {
    template: `%s | ${APP_LABELS.name}`,
    default: APP_LABELS.name,
  },
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  const hasPortalAccess = await hasResidentSession()

  if (!user) {
    // S4: a tandem volunteer is signed in but is not staff — send them to
    // their own area rather than round the login form forever.
    if (await getCurrentVolunteer()) redirect(TANDEM_VOLUNTEER_HOME)
    redirect('/login')
  }

  // The one number in the navigation: people waiting on this staff member.
  // @see lib/inbox/waiting.ts
  const megaMenuGroups = withInboxBadge(visibleMegaMenuGroups(user), await waitingBadgeCount(user))
  const systemLinks = visibleSystemLinks(user)
  const visiting = await isVisiting()
  const viewAccess = viewSwitcherAccess({
    user,
    visiting,
    hasStaffAccess: true,
    hasPortalAccess,
    current: 'staff',
    demoEnabled: demoEnabled(),
  })

  const userMenu = (position: 'topbar' | 'rail') => (
    <UserMenu
      user={{ name: user.name, email: user.email, role: user.role }}
      roleLabel={user.isSystemAdmin ? ACCESS_LEVELS.ADMINISTRATION.label : undefined}
      deskDescription={
        user.isSystemAdmin ? ACCESS_LEVELS.ADMINISTRATION.hint : deskFor(user.role).description
      }
      viewAccess={viewAccess}
      systemLinks={systemLinks}
      position={position}
    />
  )

  return (
    <LinkAccess held={LINKED_PERMISSIONS.filter((one) => hasPermission(user, one))}>
      <AdminUrlFeedback />
      {/* First on the page, for a screen reader and for an eye: everything
          below it belongs to somebody else. */}
      {user.impersonatorId && (
        <ImpersonationBanner
          viewingAsName={user.name}
          roleLabel={ROLE_LABELS[user.role] ?? user.role}
        />
      )}
      {user.isSimulated && (
        <PresenterBar side="staff" role={presenterRoleOf(user)} visiting={visiting} />
      )}
      <a href="#admin-main" className="skip-link">
        Zum Inhalt springen
      </a>

      <header className="shell-topbar">
        <Logo href="/" size="lg" />
        <div className="flex items-center">
          <ThemeToggle />
          {userMenu('topbar')}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[96rem]">
        <aside className="shell-rail">
          <div className="mb-4 px-3">
            <Logo href="/" size="lg" />
          </div>
          <AdminSidebar groups={megaMenuGroups} />
          <div className="mt-2 flex items-center gap-1">
            {userMenu('rail')}
            <ThemeToggle />
          </div>
        </aside>

        {/* min-w-0: a flex item cannot shrink below its content's intrinsic
            width by default, so one wide child would push the whole column
            past the viewport instead of scrolling inside itself. */}
        <main
          id="admin-main"
          className="min-w-0 flex-1 px-4 pb-28 pt-2 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10"
        >
          {/* An inspector has only their visits; the page itself is the list. */}
          {user.role !== CONTRACTOR_ROLE && <NextBar stamp={new Date().toISOString()} />}
          {children}
          {/* The borrowed-view bar floats above the tabs on a phone. */}
          {user.impersonatorId && <div className="h-32 lg:hidden" aria-hidden="true" />}
        </main>
      </div>

      <MobileNav groups={megaMenuGroups} />
    </LinkAccess>
  )
}
