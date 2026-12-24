import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PortalNav, PortalTitle } from '../PortalNav'
import { BRAND } from '@/lib/config/brand'
import { IMPERSONATION_LABELS } from '@/lib/auth/impersonation'
import { de } from '@/lib/i18n/dictionaries/de'

let mockPathname = '/portal'

vi.mock('next/navigation', async () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ refresh: vi.fn() }),
}))

vi.mock('next/link', async () => ({
  __esModule: true,
  default: ({
    href,
    children,
    className,
    ...rest
  }: {
    href: string
    children: React.ReactNode
    className?: string
  }) => (
    <a href={href} className={className} {...rest}>
      {children}
    </a>
  ),
}))

vi.mock('@/lib/constants/labels', async () => await vi.importActual('@/lib/constants/labels'))

function renderNav(hasStaffAccess?: boolean) {
  // An account with a staff session AND a client session holds both views.
  const viewAccess = {
    views: hasStaffAccess ? { staff: true, portal: true, current: 'portal' as const } : null,
    colleagues: false,
    back: false,
    demo: false,
  }
  return render(<PortalNav viewAccess={viewAccess} />)
}

function openAccount() {
  fireEvent.click(screen.getByRole('button', { name: 'Konto' }))
}

describe('PortalNav', () => {
  beforeEach(() => {
    mockPathname = '/portal'
  })

  it('renders the brand link to /portal, named by the brand not by this file', () => {
    // Asserting the literal "Mein Zuhause" is what let the nav and the page
    // metadata drift apart in the first place. The name is the brand's
    // decision, so the test reads the same source the component does.
    render(<PortalTitle />)
    expect(screen.getByRole('link', { name: BRAND.portalName })).toHaveAttribute('href', '/portal')
  })

  it('gives every header link a 44px hit area — the brand link was 24px high', () => {
    renderNav()
    openAccount()
    const short = screen
      .getAllByRole('link')
      .filter((link) => !(link.getAttribute('class') ?? '').includes('min-h-[44px]'))
      .map((link) => link.textContent)
    expect(short).toEqual([])
  })

  it('keeps destinations out of the header — they live in the sidebar and tabs', () => {
    renderNav()
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it('offers a compact language switcher, not a grid of every locale', () => {
    renderNav()
    expect(screen.getByRole('combobox', { name: 'Sprache wechseln' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Shqip' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Soomaali' })).not.toBeInTheDocument()
  })

  it('no longer renders a hamburger', () => {
    renderNav()
    expect(screen.queryByRole('button', { name: /Menü öffnen/i })).not.toBeInTheDocument()
  })

  it('hides account destinations until the dropdown is opened', () => {
    renderNav()
    expect(screen.queryByRole('link', { name: 'Profil' })).not.toBeInTheDocument()

    openAccount()
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveAttribute('href', '/portal/profile')
    expect(screen.getByRole('link', { name: 'Hilfe' })).toHaveAttribute('href', '/portal/help')
  })

  it('calls the staff side the same on both sides', () => {
    expect(de['nav.viewStaff']).toBe(IMPERSONATION_LABELS.viewStaff)
  })

  it('shows no view switcher for a client without a staff session', () => {
    renderNav(false)
    openAccount()
    expect(screen.queryByRole('link', { name: 'Team-Ansicht' })).not.toBeInTheDocument()
  })

  it('offers both views to a staff user linked to a resident, portal marked current', () => {
    renderNav(true)
    openAccount()
    expect(screen.getByRole('link', { name: 'Team-Ansicht' })).toHaveAttribute('href', '/')
    // The brand link carries the same name; the switcher entry is the marked one.
    const marked = screen
      .getAllByRole('link', { name: /Mein Bereich/ })
      .filter((link) => link.getAttribute('aria-current') === 'true')
    expect(marked).toHaveLength(1)
    expect(marked[0]).toHaveAttribute('href', '/portal')
  })

  it('renders the logout submit button in the account menu', () => {
    renderNav()
    openAccount()
    expect(screen.getByRole('button', { name: 'Abmelden' })).toHaveAttribute('type', 'submit')
  })
})
