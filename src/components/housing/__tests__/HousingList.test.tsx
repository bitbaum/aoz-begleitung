import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { HousingList, HousingListItem } from '../HousingList'
import { HOUSING_LIST_LABELS } from '@/lib/constants/labels'

// --- Mocks ---

vi.mock('next/link', async () => ({
  __esModule: true,
  default: ({
    href,
    children,
    className,
  }: {
    href: string
    children: React.ReactNode
    className?: string
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

/*
 * The label constants are NOT mocked, deliberately.
 *
 * They used to be — the same object hand-copied into two `jest.mock` factories,
 * one for the barrel and one for `labels`. Both copies had already drifted
 * (neither carried `buildingGroup` or `ungroupedBuilding`), and the drift was
 * invisible because a test that asserts on its own fixture always agrees with
 * it. Adding `conflictCount` to the real object turned that silent staleness
 * into a crash, which is the good outcome: these are pure strings with no
 * side effects, so mocking them buys nothing and guarantees a second source of
 * truth for exactly the values the component exists to render.
 */

vi.mock('@/lib/constants/labels/housing', async () => ({
  HOUSING_STATUS_LABELS: {
    AVAILABLE: 'Verfügbar',
    FULL: 'Voll belegt',
    MAINTENANCE: 'In Wartung',
    CLOSED: 'Geschlossen',
  },
}))

// --- Tests for the resident-chosen name ---

describe('the name residents gave their home', () => {
  it('shows it alongside the code once they have chosen one', () => {
    render(<HousingList units={[makeUnit({ id: '1', code: 'U05', nickname: 'Casa Harmonie' })]} />)
    expect(screen.getByText('Casa Harmonie (U05)')).toBeInTheDocument()
  })

  it('shows the bare code when they have not', () => {
    // No empty brackets, and no invented name.
    render(<HousingList units={[makeUnit({ id: '1', code: 'U05', nickname: null })]} />)
    expect(screen.getByText('U05')).toBeInTheDocument()
  })
})

// --- Helpers ---

function makeUnit(overrides: Partial<HousingListItem> & { id: string }): HousingListItem {
  return {
    id: overrides.id,
    code: overrides.code ?? `UNIT-${overrides.id}`,
    nickname: overrides.nickname ?? null,
    address: overrides.address ?? 'Musterstrasse 1',
    status: overrides.status ?? 'AVAILABLE',
    totalBeds: overrides.totalBeds ?? 4,
    totalRooms: overrides.totalRooms ?? 2,
    wheelchairAccess: overrides.wheelchairAccess ?? false,
    placementCount: overrides.placementCount ?? 2,
    incidentCount: overrides.incidentCount ?? 0,
  }
}

// --- Tests ---

describe('HousingList', () => {
  // ── Empty states ──────────────────────────────────────────────────────────

  it('shows default empty message when no units exist', () => {
    render(<HousingList units={[]} />)
    expect(screen.getByText('Noch keine Unterkünfte vorhanden')).toBeInTheDocument()
  })

  // ── Unit card rendering ───────────────────────────────────────────────────

  it('renders each unit card with code and address', () => {
    const units = [makeUnit({ id: 'u1', code: 'A01', address: 'Bahnhofstr. 5' })]
    render(<HousingList units={units} />)
    expect(screen.getByText('A01')).toBeInTheDocument()
    expect(screen.getByText(/Bahnhofstr\. 5/)).toBeInTheDocument()
  })

  it('links each unit card to /housing/<id>', () => {
    const units = [makeUnit({ id: 'unit-42', code: 'B02' })]
    render(<HousingList units={units} />)
    expect(screen.getByRole('link', { name: /B02/ })).toHaveAttribute('href', '/housing/unit-42')
  })

  it('renders the status badge with correct label', () => {
    const units = [makeUnit({ id: 'u1', status: 'MAINTENANCE' })]
    render(<HousingList units={units} />)
    expect(screen.getByText('In Wartung')).toBeInTheDocument()
  })

  it('says so when wheelchairAccess is true', () => {
    const units = [makeUnit({ id: 'u1', wheelchairAccess: true })]
    render(<HousingList units={units} />)
    expect(screen.getByText(new RegExp(HOUSING_LIST_LABELS.wheelchair))).toBeInTheDocument()
  })

  it('says nothing when wheelchairAccess is false', () => {
    const units = [makeUnit({ id: 'u1', wheelchairAccess: false })]
    render(<HousingList units={units} />)
    expect(screen.queryByText(new RegExp(HOUSING_LIST_LABELS.wheelchair))).not.toBeInTheDocument()
  })

  it('says how many beds are taken and how many are free', () => {
    render(<HousingList units={[makeUnit({ id: 'u1', placementCount: 3, totalBeds: 5 })]} />)
    expect(screen.getByText(new RegExp(HOUSING_LIST_LABELS.bedsTaken(3, 5)))).toBeInTheDocument()
    expect(screen.getByText(HOUSING_LIST_LABELS.bedsFree(2))).toBeInTheDocument()
  })

  it('gives a full flat no chip: it is doing its job', () => {
    const { container } = render(
      <HousingList
        units={[makeUnit({ id: 'u1', status: 'FULL', placementCount: 4, totalBeds: 4 })]}
      />,
    )
    expect(container.querySelector('.badge')).not.toBeInTheDocument()
  })

  // ── Conflict indicator ────────────────────────────────────────────────────

  it('shows conflict count when incidentCount > 0', () => {
    const units = [makeUnit({ id: 'u1', incidentCount: 3 })]
    render(<HousingList units={units} />)
    expect(screen.getByText(/3 Konflikte/)).toBeInTheDocument()
  })

  it('says "1 Konflikt", not "1 Konflikte"', () => {
    // The value the badge exists for, and the only one the old hardcoded
    // `{n} Konflikte` got wrong. It read "1 Konflikte" on the live housing
    // list while the test above — written for n = 3 — stayed green.
    const units = [makeUnit({ id: 'u1', incidentCount: 1 })]
    render(<HousingList units={units} />)
    expect(screen.getByText('1 Konflikt')).toBeInTheDocument()
    expect(screen.queryByText(/1 Konflikte/)).not.toBeInTheDocument()
  })

  it('hides conflict text when incidentCount === 0', () => {
    const units = [makeUnit({ id: 'u1', incidentCount: 0 })]
    render(<HousingList units={units} />)
    expect(screen.queryByText(/Konflikte/)).not.toBeInTheDocument()
  })
})
