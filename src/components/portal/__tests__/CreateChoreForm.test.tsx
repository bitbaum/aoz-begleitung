import type { Mock } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { CreateChoreForm } from '../CreateChoreForm'
import { LocaleProvider } from '@/lib/i18n/LocaleProvider'

// --- Mocks ---

// Labels and templates come from the real config and the German dictionary:
// mocking them is how this form once rendered German in every language
// without a single test noticing.

const mockPush = vi.fn()
const mockRefresh = vi.fn()
vi.mock('next/navigation', async () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}))

// --- Helpers ---

function mockFetchSuccess(id?: string) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: id ? { id } : {} }),
  } as unknown as Response)
}

function mockFetchApiError(message = 'Ungültig') {
  global.fetch = vi.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: message }),
  } as unknown as Response)
}

function mockFetchNetworkError() {
  global.fetch = vi.fn().mockRejectedValue(new Error('Network error'))
}

// --- Tests ---

describe('CreateChoreForm', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  // ── Rendering ───────────────────────────────────────────────────────────

  it('renders the title input and submit button', () => {
    render(<CreateChoreForm />)
    expect(screen.getByLabelText(/Titel/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aufgabe erstellen' })).toBeInTheDocument()
  })

  it('renders all template buttons', () => {
    render(<CreateChoreForm />)
    expect(screen.getByText('Vorlage verwenden')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Badezimmer putzen/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /♻️\s*Abfall rausbringen/ })).toBeInTheDocument()
  })

  it('renders category and priority selects', () => {
    render(<CreateChoreForm />)
    expect(screen.getByLabelText('Kategorie')).toBeInTheDocument()
    expect(screen.getByLabelText('Priorität')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Reinigung/i })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Normal' })).toBeInTheDocument()
  })

  // ── Template picker ─────────────────────────────────────────────────────

  it('fills in title and instructions when a template is applied', () => {
    render(<CreateChoreForm />)
    fireEvent.click(screen.getByRole('button', { name: /♻️\s*Abfall rausbringen/ }))

    expect(screen.getByLabelText(/Titel/)).toHaveValue('Abfall rausbringen')
    expect(screen.getByLabelText(/Anleitung/)).toHaveValue('Der Container steht hinter dem Haus.')
  })

  it("fills in the template in the reader's language", () => {
    render(
      <LocaleProvider locale="tr">
        <CreateChoreForm />
      </LocaleProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /♻️\s*Çöpü çıkarmak/ }))

    expect(screen.getByLabelText(/Başlık/)).toHaveValue('Çöpü çıkarmak')
    expect(screen.queryByText(/Vorlage verwenden|Aufgabe erstellen/)).not.toBeInTheDocument()
  })

  it('fills in estimatedMinutes when a template is applied', () => {
    render(<CreateChoreForm />)
    fireEvent.click(screen.getByRole('button', { name: /Badezimmer putzen/i }))

    expect(screen.getByLabelText(/Dauer/)).toHaveValue(30)
  })

  it('fills in scheduleHuman when template has a schedule', () => {
    render(<CreateChoreForm />)
    fireEvent.click(screen.getByRole('button', { name: /Badezimmer putzen/i }))

    expect(screen.getByLabelText(/Zeitplan/)).toHaveValue('Wöchentlich')
  })

  it('can switch between templates', () => {
    render(<CreateChoreForm />)

    fireEvent.click(screen.getByRole('button', { name: /Badezimmer putzen/i }))
    expect(screen.getByLabelText(/Titel/)).toHaveValue('Badezimmer putzen')

    fireEvent.click(screen.getByRole('button', { name: /♻️\s*Abfall rausbringen/ }))
    expect(screen.getByLabelText(/Titel/)).toHaveValue('Abfall rausbringen')
  })

  // ── Schedule field visibility ────────────────────────────────────────────

  it('shows schedule field when task type starts with RECURRING', () => {
    render(<CreateChoreForm />)
    // Default taskType is RECURRING_AS_NEEDED — schedule field should be visible
    expect(screen.getByLabelText(/Zeitplan/)).toBeInTheDocument()
  })

  it('hides schedule field when ONE_TIME task type is selected', () => {
    render(<CreateChoreForm />)
    fireEvent.click(screen.getByRole('button', { name: /Einmalig/i }))
    expect(screen.queryByLabelText(/Zeitplan/)).not.toBeInTheDocument()
  })

  it('shows schedule field again when switching back to RECURRING', () => {
    render(<CreateChoreForm />)
    fireEvent.click(screen.getByRole('button', { name: /Einmalig/i }))
    expect(screen.queryByLabelText(/Zeitplan/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Regelmässig/i }))
    expect(screen.getByLabelText(/Zeitplan/)).toBeInTheDocument()
  })

  // ── Submission ──────────────────────────────────────────────────────────

  it('submits to /api/portal/chores as POST with FormData', async () => {
    mockFetchSuccess()
    render(<CreateChoreForm />)

    fireEvent.change(screen.getByLabelText(/Titel/), { target: { value: 'Küche aufräumen' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Aufgabe erstellen' }).closest('form')!)

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1))
    const [url, options] = (global.fetch as Mock).mock.calls[0]
    expect(url).toBe('/api/portal/chores')
    expect(options.method).toBe('POST')
    expect(options.body).toBeInstanceOf(FormData)
    expect((options.body as FormData).get('title')).toBe('Küche aufräumen')
  })

  it('redirects to the created chore with the created flag on success', async () => {
    mockFetchSuccess('chore-9')
    render(<CreateChoreForm />)

    fireEvent.change(screen.getByLabelText(/Titel/), { target: { value: 'Test Aufgabe' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Aufgabe erstellen' }).closest('form')!)

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith('/portal/chores/chore-9?created=true'),
    )
    expect(mockRefresh).toHaveBeenCalled()
  })

  it('shows API error message when submission fails', async () => {
    mockFetchApiError('Aufgabe ungültig')
    render(<CreateChoreForm />)

    fireEvent.change(screen.getByLabelText(/Titel/), { target: { value: 'Test' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Aufgabe erstellen' }).closest('form')!)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Aufgabe ungültig')
    })
    // Form stays visible
    expect(screen.getByLabelText(/Titel/)).toBeInTheDocument()
  })

  it('shows generic error on network failure', async () => {
    mockFetchNetworkError()
    render(<CreateChoreForm />)

    fireEvent.change(screen.getByLabelText(/Titel/), { target: { value: 'Test' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Aufgabe erstellen' }).closest('form')!)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Ein Fehler ist aufgetreten. Bitte erneut versuchen.',
      )
    })
  })

  it('shows pending label while submitting', async () => {
    let resolve: (v: unknown) => void
    global.fetch = vi.fn().mockReturnValue(
      new Promise((r) => {
        resolve = r
      }),
    )

    render(<CreateChoreForm />)
    fireEvent.change(screen.getByLabelText(/Titel/), { target: { value: 'Test' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Aufgabe erstellen' }).closest('form')!)

    expect(await screen.findByRole('button', { name: 'Wird erstellt …' })).toBeDisabled()

    await act(async () => {
      resolve!({ ok: true })
    })
  })
})
