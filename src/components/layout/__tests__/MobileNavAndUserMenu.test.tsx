import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent, act, within } from '@testing-library/react'

// --- Navigation mock ---

vi.mock('next/navigation', async () => ({
  usePathname: () => mockPathname,
  useRouter: () => mockRouter,
}))

let mockPathname = '/'
const mockRouter = { push: vi.fn(), refresh: vi.fn() }

// --- next/link mock ---

vi.mock('next/link', async () => ({
  __esModule: true,
  // Spread the rest: this mock used to forward only the four props it named,
  // so any attribute the component set — aria-current among them — vanished
  // before a test could see it. A mock that silently drops attributes makes
  // accessibility regressions untestable.
  default: ({
    href,
    children,
    className,
    onClick,
    ...rest
  }: {
    href: string
    children: React.ReactNode
    className?: string
    onClick?: () => void
  } & Record<string, unknown>) => (
    <a href={href} className={className} onClick={onClick} {...rest}>
      {children}
    </a>
  ),
}))

// --- Config/constants mocks ---

vi.mock('@/lib/constants/labels', async () => ({
  APP_LABELS: { tagline: 'Kompatibles Wohnen' },
  UI_LABELS: {
    more: 'Mehr',
    mainNavigation: 'Hauptnavigation',
    menuClose: 'Menü schliessen',
    navigation: 'Navigation',
    userMenu: 'Benutzermenü',
    switchToPortal: 'Zum Portal wechseln',
    logout: 'Abmelden',
    loggingOut: 'Abmelden...',
  },
  ROLE_LABELS: { ADMIN: 'Administrator' },
}))

vi.mock('@/components/ui/Logo', async () => ({
  Logo: ({ size }: { size?: string }) => <div data-testid={`logo-${size}`} />,
}))

// --- Component imports (after mocks) ---
import { MEGAMENU_GROUPS, staffTabItems, type MegaMenuGroup } from '@/lib/config/navigation'
import { MobileNav } from '../MobileNav'
import { UserMenu } from '../UserMenu'

const NO_VIEWS = { views: null, back: false, demo: false }
const BOTH_VIEWS = {
  views: { staff: true, portal: true, current: 'staff' as const },
  back: false,
  demo: false,
}

// =============================================================================
// MobileNav
// =============================================================================

const link = (href: string, label: string) => ({
  href,
  icon: 'home' as const,
  label,
  desc: label,
})
const GROUPS: MegaMenuGroup[] = [
  { href: '/', icon: 'home', label: 'Übersicht' },
  {
    label: 'Personen',
    items: [
      link('/residents', 'Alle Personen'),
      link('/residents/new', 'Neue Person'),
      link('/rules', 'Hausregeln'),
    ],
  },
]

describe('MobileNav', () => {
  beforeEach(() => {
    mockPathname = '/'
  })

  const more = () => screen.getByRole('button', { name: 'Mehr' })
  const openSheet = () => {
    fireEvent.click(more())
    return within(screen.getByRole('dialog'))
  }

  it('pins at most four places, only ones this role may open', () => {
    const { container } = render(<MobileNav groups={GROUPS} />)
    const pinned = Array.from(container.querySelectorAll('.tab-bar a')).map((a) =>
      a.getAttribute('href'),
    )
    expect(pinned).toEqual(['/', '/residents'])
    expect(staffTabItems(MEGAMENU_GROUPS).length).toBeLessThanOrEqual(4)
  })

  it('marks the open tab, and keeps it marked on a page below it', () => {
    mockPathname = '/residents/abc'
    const { container } = render(<MobileNav groups={GROUPS} />)
    expect(container.querySelector('.tab-bar a[aria-current="page"]')).toHaveAttribute(
      'href',
      '/residents',
    )
    expect(more().className).toBe('tab-item')
  })

  it('marks «Mehr» when the open page is in the sheet', () => {
    mockPathname = '/rules'
    render(<MobileNav groups={GROUPS} />)
    expect(more().className).toContain('tab-item-active')
    expect(openSheet().getByRole('link', { name: 'Hausregeln' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('has nothing hidden to tab into while closed', () => {
    render(<MobileNav groups={GROUPS} />)
    expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
    expect(more()).toHaveAttribute('aria-expanded', 'false')
  })

  it('lists every place under its heading, but no creation shortcuts', () => {
    render(<MobileNav groups={GROUPS} />)
    const sheet = openSheet()
    expect(more()).toHaveAttribute('aria-expanded', 'true')
    expect(sheet.getByText('Personen')).toBeInTheDocument()
    expect(sheet.getByRole('link', { name: 'Alle Personen' })).toHaveAttribute('href', '/residents')
    expect(sheet.queryByText('Neue Person')).not.toBeInTheDocument()
  })

  it.each([
    [
      'the close button',
      () => fireEvent.click(screen.getByRole('button', { name: 'Menü schliessen' })),
    ],
    ['a tap outside', () => fireEvent.click(document.querySelector('.scrim')!)],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    [
      'choosing a place',
      () => fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('link')[0]!),
    ],
  ])('closes with %s, freeing the page and returning the focus', (_name, closeIt) => {
    render(<MobileNav groups={GROUPS} />)
    more().focus()
    openSheet()
    expect(document.body.style.overflow).toBe('hidden')
    act(closeIt)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body.style.overflow).toBe('')
    expect(more()).toHaveFocus()
  })
})

// =============================================================================
// UserMenu
// =============================================================================

const BASE_USER = { name: 'Anna Meier', email: 'anna@example.com', role: 'ADMIN' }

describe('UserMenu', () => {
  beforeEach(() => {
    mockRouter.push.mockClear()
    mockRouter.refresh.mockClear()
    global.fetch = vi.fn().mockResolvedValue({ ok: true })
  })

  it('renders toggle button with aria-label', () => {
    render(<UserMenu user={BASE_USER} />)
    expect(screen.getByRole('button', { name: 'Benutzermenü' })).toBeInTheDocument()
  })

  it('shows user initials in avatar', () => {
    render(<UserMenu user={BASE_USER} />)
    expect(screen.getByText('AM')).toBeInTheDocument()
  })

  it('dropdown is hidden initially', () => {
    render(<UserMenu user={BASE_USER} />)
    expect(screen.queryByText('anna@example.com')).not.toBeInTheDocument()
  })

  it('opens dropdown when button clicked', () => {
    render(<UserMenu user={BASE_USER} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    expect(screen.getByText('anna@example.com')).toBeInTheDocument()
  })

  it('shows user name in dropdown', () => {
    render(<UserMenu user={BASE_USER} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    // Name appears in header + dropdown
    expect(screen.getAllByText('Anna Meier').length).toBeGreaterThanOrEqual(1)
  })

  it('shows role label in dropdown', () => {
    render(<UserMenu user={BASE_USER} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    expect(screen.getByText('Administrator')).toBeInTheDocument()
  })

  it('toggle button has aria-expanded=true when open', () => {
    render(<UserMenu user={BASE_USER} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    expect(screen.getByRole('button', { name: 'Benutzermenü' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('closes dropdown on outside mousedown', () => {
    render(<UserMenu user={BASE_USER} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    fireEvent.mouseDown(document.body)
    expect(screen.queryByText('anna@example.com')).not.toBeInTheDocument()
  })

  it('shows no view switcher for an account with a single view', () => {
    render(<UserMenu user={BASE_USER} viewAccess={NO_VIEWS} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    expect(screen.queryByTestId('view-switcher')).not.toBeInTheDocument()
    expect(screen.queryByText('Zum Portal wechseln')).not.toBeInTheDocument()
  })

  it('offers no «Abmelden» inside a view: the way back is the only way out', () => {
    render(<UserMenu user={BASE_USER} viewAccess={{ ...NO_VIEWS, back: true }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    expect(screen.getByRole('button', { name: 'Zurück zu meinem Konto' })).toBeInTheDocument()
    expect(screen.queryByText('Abmelden')).not.toBeInTheDocument()
  })

  it('offers both views, marks the current one, and links to /portal', () => {
    render(<UserMenu user={BASE_USER} viewAccess={BOTH_VIEWS} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    expect(screen.getByRole('link', { name: /Mein Bereich/ })).toHaveAttribute('href', '/portal')
    expect(screen.getByRole('link', { name: /Team-Ansicht/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it('shows logout button', () => {
    render(<UserMenu user={BASE_USER} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeInTheDocument()
  })

  it('calls logout API and redirects on logout click', async () => {
    render(<UserMenu user={BASE_USER} />)
    fireEvent.click(screen.getByRole('button', { name: 'Benutzermenü' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }))
    })
    expect(global.fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    expect(mockRouter.push).toHaveBeenCalledWith('/login')
  })

  it('shows initials from multi-word name', () => {
    render(<UserMenu user={{ ...BASE_USER, name: 'Max Müller' }} />)
    expect(screen.getByText('MM')).toBeInTheDocument()
  })

  it('caps initials at 2 characters', () => {
    render(<UserMenu user={{ ...BASE_USER, name: 'Anna Berta Clara' }} />)
    expect(screen.getByText('AB')).toBeInTheDocument()
  })
})

// =============================================================================
// FairnessSummary
// =============================================================================

vi.mock('@/lib/config/household-tasks', async () => ({
  CHORE_LABELS: {
    balance: {
      title: 'Aufgaben-Saldo',
      subtitle: 'Diesen Monat, in Minuten',
      explainer: 'Fast alle überschätzen den eigenen Anteil.',
      done: 'Geleistet',
      share: 'Anteil',
      net: 'Saldo',
      netHint: 'Saldo = geleistet minus Anteil.',
      settleHint: 'Ein Saldo wird mit der nächsten Aufgabe ausgeglichen.',
      minutes: 'Min.',
      empty: 'Diesen Monat wurde noch nichts erledigt.',
    },
  },
}))

import { ChoreBalanceSummary } from '../../portal/ChoreBalanceSummary'

const row = (
  code: string,
  doneMinutes: number,
  shareMinutes: number,
  extra: { residentId?: string; displayName?: string | null } = {},
) => ({
  residentId: extra.residentId ?? code,
  code,
  displayName: extra.displayName ?? null,
  doneMinutes,
  shareMinutes,
  balanceMinutes: doneMinutes - shareMinutes,
})

describe('ChoreBalanceSummary', () => {
  it('renders section title', () => {
    render(<ChoreBalanceSummary balances={[]} />)
    expect(screen.getByText('Aufgaben-Saldo')).toBeInTheDocument()
  })

  it('says nothing happened yet rather than drawing empty bars', () => {
    render(<ChoreBalanceSummary balances={[row('RES-001', 0, 0)]} />)
    expect(screen.getByText('Diesen Monat wurde noch nichts erledigt.')).toBeInTheDocument()
  })

  it('shows a signed balance in minutes, not a completion count', () => {
    render(<ChoreBalanceSummary balances={[row('RES-001', 60, 30), row('RES-002', 0, 30)]} />)
    expect(screen.getByText('+30 Min.')).toBeInTheDocument()
    expect(screen.getByText('-30 Min.')).toBeInTheDocument()
  })

  it('shows each person their own minutes done and their share', () => {
    render(<ChoreBalanceSummary balances={[row('RES-001', 60, 30), row('RES-002', 0, 30)]} />)
    expect(screen.getByText(/Geleistet 60 · Anteil 30 Min\./)).toBeInTheDocument()
  })

  it('prefers a self-chosen display name over the login code', () => {
    render(
      <ChoreBalanceSummary
        balances={[row('RES-001', 60, 30, { displayName: 'Fatima' }), row('RES-002', 0, 30)]}
      />,
    )
    expect(screen.getByText('Fatima')).toBeInTheDocument()
    expect(screen.queryByText('RES-001')).not.toBeInTheDocument()
  })

  it('marks the reader so they can find themselves', () => {
    render(
      <ChoreBalanceSummary
        balances={[row('RES-001', 60, 30, { residentId: 'me' }), row('RES-002', 0, 30)]}
        currentResidentId="me"
      />,
    )
    expect(screen.getByText('Sie')).toBeInTheDocument()
  })

  it('scales bars to the largest IMBALANCE, so an even month reads as even', () => {
    // Hana is 5 minutes ahead of a 100-minute share. Scaling to contribution
    // would paint that bar full and imply a winner; scaling to imbalance keeps
    // the whole panel visibly near-even.
    const { container } = render(
      <ChoreBalanceSummary balances={[row('RES-001', 105, 100), row('RES-002', 95, 100)]} />,
    )
    const widths = Array.from(container.querySelectorAll('[style*="width"]')).map(
      (b) => (b as HTMLElement).style.width,
    )
    // Half-width max: each side of centre can only ever fill 50% of the track.
    expect(widths).toEqual(['50%', '50%'])
  })

  it('draws no rank, medal or position number', () => {
    const { container } = render(
      <ChoreBalanceSummary balances={[row('RES-001', 90, 30), row('RES-002', 0, 30)]} />,
    )
    expect(container.textContent).not.toMatch(/[🥇🏆]|\b1\.\s|\bPlatz\b/)
  })
})
