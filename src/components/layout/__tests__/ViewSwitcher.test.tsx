import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('next/link', async () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const client = vi.hoisted(() => ({
  endView: vi.fn(),
}))
vi.mock('@/lib/auth/impersonation-client', () => client)

import { ViewSwitcher, STAFF_VIEW_LABELS } from '../ViewSwitcher'
import { ImpersonationBanner } from '../ImpersonationBanner'
import type { ViewSwitcherAccess } from '@/lib/auth/view-switcher'

const none: ViewSwitcherAccess = { views: null, back: false, demo: false }

beforeEach(() => vi.clearAllMocks())

function renderSwitcher(access: Partial<ViewSwitcherAccess>) {
  return render(<ViewSwitcher access={{ ...none, ...access }} viewLabels={STAFF_VIEW_LABELS} />)
}

describe('ViewSwitcher visibility', () => {
  it('renders nothing when there is nothing to switch', () => {
    const { container } = renderSwitcher({})
    expect(container).toBeEmptyDOMElement()
  })

  it('shows both views, current marked, each a plain link', () => {
    renderSwitcher({ views: { staff: true, portal: true, current: 'portal' } })
    const portal = screen.getByRole('link', { name: /Mein Bereich/ })
    expect(portal).toHaveAttribute('aria-current', 'true')
    expect(portal).toHaveTextContent('aktuell')
    const staff = screen.getByRole('link', { name: /Team-Ansicht/ })
    expect(staff).toHaveAttribute('href', '/')
    expect(staff).not.toHaveAttribute('aria-current')
  })

  it('looks at another role through the demo, saying the people are invented', () => {
    renderSwitcher({ demo: true })
    expect(screen.getByRole('link', { name: /Als andere Rolle.*erfundenen/ })).toHaveAttribute(
      'href',
      '/demo',
    )
  })

  it('offers one tap back while viewing as a colleague', async () => {
    client.endView.mockResolvedValue(null)
    renderSwitcher({ back: true })
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zu meinem Konto' }))
    await waitFor(() => expect(client.endView).toHaveBeenCalledTimes(1))
  })
})

describe('ImpersonationBanner', () => {
  it('names whose view it is and returns with one tap', async () => {
    client.endView.mockResolvedValue(null)
    render(<ImpersonationBanner viewingAsName="Jonas Coach" roleLabel="Jobcoach" />)
    expect(screen.getByRole('status')).toHaveTextContent('Jonas Coach')
    const back = screen.getByRole('button', { name: 'Zurück zu meinem Konto' })
    expect(back.className).toContain('min-h-[44px]')
    fireEvent.click(back)
    await waitFor(() => expect(client.endView).toHaveBeenCalledTimes(1))
  })

  it('stays put and says why when the way back fails', async () => {
    client.endView.mockResolvedValue('Sitzung abgelaufen')
    render(<ImpersonationBanner viewingAsName="Jonas Coach" roleLabel="Jobcoach" />)
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zu meinem Konto' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sitzung abgelaufen')
  })
})
