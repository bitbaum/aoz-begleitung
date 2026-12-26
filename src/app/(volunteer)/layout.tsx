import { redirect } from 'next/navigation'
import { UserMenu } from '@/components/layout/UserMenu'
import { PresenterBar } from '@/components/simulation/PresenterBar'
import { VolunteerRail, VolunteerTabBar } from '@/components/tandem/VolunteerNav'
import { Logo } from '@/components/ui/Logo'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { getCurrentVolunteer } from '@/lib/auth'
import { isVisiting } from '@/lib/auth/shared/session'
import { viewSwitcherAccess } from '@/lib/auth/view-switcher'
import type { NavItem } from '@/lib/config/navigation'
import { TANDEM_VOLUNTEER_HOME } from '@/lib/config/tandem'
import { ACCOUNT_SECURITY_LABELS } from '@/lib/constants/labels'
import { presenterRoleOf } from '@/lib/simulation/presenter'
import { memberUnreadByTandem, totalUnread, volunteerViewer } from '@/lib/tandem/messages'

const ACCOUNT_LINKS: NavItem[] = [
  { href: '/freiwillig/konto', icon: 'settings', label: ACCOUNT_SECURITY_LABELS.title },
]

/**
 * The volunteer's own area (B15) — a third kind of account, neither staff nor
 * client. The same frame as the other two (top bar, rail, phone tabs, account
 * menu, demo strip), holding only the volunteer's own three places: no link
 * leads into the staff side. Only a TANDEM session gets past this layout.
 */
export default async function VolunteerLayout({ children }: { children: React.ReactNode }) {
  const volunteer = await getCurrentVolunteer()
  if (!volunteer) redirect('/login')
  const viewer = await volunteerViewer(volunteer.id)
  const unread = viewer?.kind === 'VOLUNTEER' ? totalUnread(await memberUnreadByTandem(viewer)) : 0

  const visiting = await isVisiting()
  const viewAccess = viewSwitcherAccess({
    user: volunteer,
    visiting,
    hasStaffAccess: false,
    hasPortalAccess: false,
    current: 'staff',
    demoEnabled: false,
  })

  const userMenu = (position: 'topbar' | 'rail') => (
    <UserMenu
      user={{ name: volunteer.name, email: volunteer.email, role: volunteer.role }}
      systemLinks={ACCOUNT_LINKS}
      viewAccess={viewAccess}
      position={position}
    />
  )

  return (
    <>
      {volunteer.isSimulated && (
        <PresenterBar side="staff" role={presenterRoleOf(volunteer)} visiting={visiting} />
      )}
      <a href="#volunteer-main" className="skip-link">
        Zum Inhalt springen
      </a>

      <header className="shell-topbar">
        <Logo href={TANDEM_VOLUNTEER_HOME} size="lg" />
        <div className="flex items-center">
          <ThemeToggle />
          {userMenu('topbar')}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[80rem]">
        <aside className="shell-rail">
          <div className="mb-4 px-3">
            <Logo href={TANDEM_VOLUNTEER_HOME} size="lg" />
          </div>
          <VolunteerRail unread={unread} />
          <div className="mt-2 flex items-center gap-1">
            {userMenu('rail')}
            <ThemeToggle />
          </div>
        </aside>

        <main
          id="volunteer-main"
          className="min-w-0 flex-1 px-4 pb-28 pt-2 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10"
        >
          <div className="mx-auto max-w-3xl">{children}</div>
        </main>
      </div>

      <VolunteerTabBar unread={unread} />
    </>
  )
}
