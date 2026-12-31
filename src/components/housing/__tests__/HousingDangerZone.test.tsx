import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', async () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

vi.mock('@/lib/constants/labels', async () => ({
  HOUSING_DANGER_ZONE_LABELS: {
    title: 'Housing Danger Zone',
    description: 'Nur für Test-Unterkünfte.',
    blockerReportTitle: 'Blocker:',
    noDetails: 'Keine Details',
    copyReport: 'Report kopieren',
    copiedToClipboard: 'Kopiert',
    confirmPlaceholder: 'Bestätigung: DELETE',
    reasonPlaceholder: 'Grund (mind. 10 Zeichen)',
    deleteFailed: 'Fehlgeschlagen',
    deleteSuccess: 'Unterkunft gelöscht',
    deleteButton: 'Endgültig löschen',
  },
  HOUSING_BLOCKER_LABELS: { placements: 'Platzierungen', incidents: 'Vorfälle' },
}))

vi.mock('@/lib/actions', async () => ({
  hardDeleteHousingUnitProtected: vi.fn().mockResolvedValue({ success: false }),
}))

import { HousingDangerZone } from '../HousingDangerZone'

describe('HousingDangerZone', () => {
  it('renders section title', () => {
    render(<HousingDangerZone housingUnitId="unit-1" code="HU-TEST" />)
    expect(screen.getByText('Housing Danger Zone')).toBeInTheDocument()
  })

  it('is not there for a real code', () => {
    const { container } = render(<HousingDangerZone housingUnitId="unit-1" code="REAL-001" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders description', () => {
    render(<HousingDangerZone housingUnitId="unit-1" code="HU-TEST" />)
    expect(screen.getByText('Nur für Test-Unterkünfte.')).toBeInTheDocument()
  })
})
