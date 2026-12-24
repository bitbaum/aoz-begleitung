import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'

vi.mock('next/link', async () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const client = vi.hoisted(() => ({
  startView: vi.fn(),
  endView: vi.fn(),
  loadColleagues: vi.fn(),
}))
vi.mock('@/lib/auth/impersonation-client', () => client)

import { ViewSwitcher, STAFF_VIEW_LABELS } from '../ViewSwitcher'
import { ImpersonationBanner } from '../ImpersonationBanner'
import type { ViewSwitcherAccess } from '@/lib/auth/view-switcher'

const none: ViewSwitcherAccess = { views: null, colleagues: false, back: false, demo: false }
const assign = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(window, 'location', { value: { assign }, writable: true })
})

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

  it('hides the colleague list unless allowed', () => {
    renderSwitcher({ colleagues: false })
    expect(screen.queryByText('Ansicht als Kollege')).not.toBeInTheDocument()
  })

  it('shows the demo link without any code', () => {
    renderSwitcher({ demo: true })
    expect(screen.getByRole('link', { name: 'Demo-Personen' })).toHaveAttribute('href', '/demo')
  })

  it('offers one tap back while viewing as a colleague', async () => {
    client.endView.mockResolvedValue(null)
    renderSwitcher({ back: true })
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zu meiner Ansicht' }))
    await waitFor(() => expect(client.endView).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/'))
  })
})

describe('colleague list', () => {
  const people = [
    { id: 'a', name: 'Anna Betreut', role: 'BETREUUNG' },
    { id: 'b', name: 'Jonas Coach', role: 'JOBCOACH' },
  ]

  it('groups by role, disables empty roles, and starts a view with one tap', async () => {
    client.loadColleagues.mockResolvedValue(people)
    client.startView.mockResolvedValue(null)
    renderSwitcher({ colleagues: true })
    const toggle = screen.getByRole('button', { name: 'Ansicht als Kollege' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    const jobcoach = await screen.findByRole('group', { name: 'Jobcoach' })
    fireEvent.click(within(jobcoach).getByRole('button', { name: 'Jonas Coach' }))
    await waitFor(() => expect(client.startView).toHaveBeenCalledWith('b'))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/'))

    // Sozialarbeit has nobody: shown, not clickable, says so.
    const empty = screen.getByRole('group', { name: 'Sozialarbeit' })
    expect(within(empty).getByText('niemand erfasst')).toHaveAttribute('aria-disabled', 'true')
    expect(within(empty).queryByRole('button')).not.toBeInTheDocument()
    expect(client.loadColleagues).toHaveBeenCalledTimes(1)
  })

  it('offers search only when the list is long, and filters by name', async () => {
    client.loadColleagues.mockResolvedValue(people)
    const { unmount } = renderSwitcher({ colleagues: true })
    fireEvent.click(screen.getByRole('button', { name: 'Ansicht als Kollege' }))
    await screen.findByRole('group', { name: 'Jobcoach' })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    unmount()

    const many = Array.from({ length: 12 }, (_, i) => ({
      id: `p${i}`,
      name: i === 3 ? 'Selma Gesucht' : `Person ${i}`,
      role: 'BETREUUNG',
    }))
    client.loadColleagues.mockResolvedValue(many)
    renderSwitcher({ colleagues: true })
    fireEvent.click(screen.getByRole('button', { name: 'Ansicht als Kollege' }))
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'selma' } })
    expect(screen.getByRole('button', { name: 'Selma Gesucht' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Person 0' })).not.toBeInTheDocument()
  })

  it('says so when the list cannot be loaded', async () => {
    client.loadColleagues.mockResolvedValue(null)
    renderSwitcher({ colleagues: true })
    fireEvent.click(screen.getByRole('button', { name: 'Ansicht als Kollege' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('nicht geladen')
  })
})

describe('ImpersonationBanner', () => {
  it('names whose view it is and returns with one tap', async () => {
    client.endView.mockResolvedValue(null)
    render(<ImpersonationBanner viewingAsName="Jonas Coach" roleLabel="Jobcoach" />)
    expect(screen.getByRole('status')).toHaveTextContent('Jonas Coach')
    const back = screen.getByRole('button', { name: 'Zurück zu meiner Ansicht' })
    expect(back.className).toContain('min-h-[44px]')
    fireEvent.click(back)
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/'))
  })

  it('stays put and says why when the way back fails', async () => {
    client.endView.mockResolvedValue('Sitzung abgelaufen')
    render(<ImpersonationBanner viewingAsName="Jonas Coach" roleLabel="Jobcoach" />)
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zu meiner Ansicht' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sitzung abgelaufen')
    expect(assign).not.toHaveBeenCalled()
  })
})
