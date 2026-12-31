import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ClientFactsBoard } from '../ClientFactsBoard'

const mockDelete = vi.fn()
vi.mock('@/lib/actions/client-facts', async () => ({
  deleteClientFact: (...args: unknown[]) => mockDelete(...args),
  saveHealthContact: vi.fn(),
  saveInsurance: vi.fn(),
  saveLegalContact: vi.fn(),
  savePermit: vi.fn(),
}))
vi.mock('@/lib/i18n/LocaleProvider', async () => ({
  useLocale: () => 'de',
  useT: () => (key: string) => key,
  useResidentError: () => (message: string) => message,
}))

/** Every label is its own name, so the test reads what the component asks for. */
const labels = new Proxy({ permitTypes: {} } as Record<string, unknown>, {
  get: (target, key) => (key in target ? target[key as string] : String(key)),
}) as never

function board() {
  return render(
    <ClientFactsBoard
      locale="de"
      labels={labels}
      insurances={[
        {
          id: 'ins-1',
          insurerName: 'Kasse Beispiel',
          policyNumber: '12.345',
          validUntil: null,
          status: 'PENDING',
          staffNote: null,
        },
      ]}
      contacts={[]}
      permit={null}
    />,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mockDelete.mockResolvedValue({ ok: true })
})

describe('taking an entry away', () => {
  it('does nothing on the first tap but ask', () => {
    board()

    fireEvent.click(screen.getByRole('button', { name: 'remove' }))

    expect(mockDelete).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'cancel' })).toBeInTheDocument()
  })

  it('keeps the entry when the person says no', () => {
    board()

    fireEvent.click(screen.getByRole('button', { name: 'remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }))

    expect(mockDelete).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'cancel' })).not.toBeInTheDocument()
  })

  it('removes it on the second tap, and says why when that fails', async () => {
    mockDelete.mockResolvedValue({ ok: false, error: 'nicht möglich' })
    board()

    fireEvent.click(screen.getByRole('button', { name: 'remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'remove' }))

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('INSURANCE', 'ins-1'))
    expect(await screen.findByText('nicht möglich')).toBeInTheDocument()
  })
})
