import { redirect } from 'next/navigation'
import { Logo } from '@/components/ui/Logo'
import { SignOutButton } from '@/components/tandem/SignOutButton'
import { getCurrentVolunteer } from '@/lib/auth'

/**
 * The volunteer's own area (B15) — a third kind of account, neither staff nor
 * client. Deliberately NOT under (admin): no staff navigation, no dashboard,
 * no link into anything else. Only a TANDEM session gets past this layout.
 */
export default async function VolunteerLayout({ children }: { children: React.ReactNode }) {
  const volunteer = await getCurrentVolunteer()
  if (!volunteer) redirect('/login')
  return (
    <div className="min-h-screen bg-ui-canvas">
      <header className="chrome-bar">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Logo href="/freiwillig" size="md" />
          <SignOutButton label="Abmelden" />
        </div>
      </header>
      <main id="volunteer-main" className="mx-auto max-w-3xl px-4 py-8">
        {children}
      </main>
    </div>
  )
}
