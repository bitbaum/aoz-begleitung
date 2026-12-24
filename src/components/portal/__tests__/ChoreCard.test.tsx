import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ChoreCard } from '../ChoreCard'

// --- Mocks ---

vi.mock('next/link', async () => ({
  __esModule: true,
  default: ({
    href,
    children,
    className,
    title,
  }: {
    href: string
    children: React.ReactNode
    className?: string
    title?: string
  }) => (
    <a href={href} className={className} title={title}>
      {children}
    </a>
  ),
}))

// Labels come from the real German dictionary — see CreateChoreForm.test.tsx.

vi.mock('@/lib/utils', async () => ({
  formatDate: (date: string) => `formatted:${date}`,
}))

// --- Helpers ---

const BASE_TASK = {
  id: 'task-1',
  title: 'Küche putzen',
  category: 'CLEANING',
  currentStatus: 'IDLE',
  priority: 'NORMAL',
  isCompleted: false,
  taskType: 'RECURRING',
  completions: [] as Array<{
    completedAt: string
    completedBy: { code: string; displayName: string | null }
  }>,
  attentionFlags: [] as Array<{ id: string }>,
  requests: [] as Array<{ id: string }>,
}

function renderCard(taskOverrides = {}, isCompleting = false, onQuickComplete = vi.fn()) {
  const task = { ...BASE_TASK, ...taskOverrides }
  return render(
    <ChoreCard task={task} onQuickComplete={onQuickComplete} isCompleting={isCompleting} />,
  )
}

// --- Tests ---

describe('ChoreCard', () => {
  // ── Task link ─────────────────────────────────────────────────────────────

  it('renders a link to the task detail page', () => {
    renderCard()
    expect(screen.getByRole('link', { name: /Küche putzen/ })).toHaveAttribute(
      'href',
      '/portal/chores/task-1',
    )
  })

  it('displays the task title', () => {
    renderCard()
    expect(screen.getByText('Küche putzen')).toBeInTheDocument()
  })

  // ── Category icon ─────────────────────────────────────────────────────────

  it('renders the category icon for CLEANING', () => {
    const { container } = renderCard({ category: 'CLEANING' })
    expect(container.querySelector('.lucide-brush')).toBeInTheDocument()
  })

  it('falls back to OTHER icon for unknown category', () => {
    const { container } = renderCard({ category: 'UNKNOWN_CAT' })
    expect(container.querySelector('.lucide-clipboard-list')).toBeInTheDocument()
  })

  // ── Status badge ──────────────────────────────────────────────────────────

  it('hides status badge when status is IDLE', () => {
    renderCard({ currentStatus: 'IDLE' })
    expect(screen.queryByText('Bereit')).not.toBeInTheDocument()
  })

  it('shows status badge for non-IDLE statuses', () => {
    renderCard({ currentStatus: 'NEEDS_ATTENTION' })
    expect(screen.getByText('Braucht Aufmerksamkeit')).toBeInTheDocument()
  })

  it('shows status badge for REQUESTED status', () => {
    renderCard({ currentStatus: 'REQUESTED' })
    expect(screen.getByText('Angefragt')).toBeInTheDocument()
  })

  // ── Priority badge ────────────────────────────────────────────────────────

  it('shows "!" for URGENT priority', () => {
    renderCard({ priority: 'URGENT' })
    expect(screen.getByText('!')).toBeInTheDocument()
  })

  it('shows "↑" for HIGH priority', () => {
    renderCard({ priority: 'HIGH' })
    expect(screen.getByText('↑')).toBeInTheDocument()
  })

  it('hides priority badge for NORMAL priority', () => {
    renderCard({ priority: 'NORMAL' })
    expect(screen.queryByText('!')).not.toBeInTheDocument()
    expect(screen.queryByText('↑')).not.toBeInTheDocument()
  })

  // ── Last completion ───────────────────────────────────────────────────────

  it('shows "Noch nie" when there are no completions', () => {
    renderCard({ completions: [] })
    expect(screen.getByText(/Noch nie/)).toBeInTheDocument()
  })

  it('shows formatted last completion date and code', () => {
    renderCard({
      completions: [
        { completedAt: '2024-01-15', completedBy: { code: 'RES-001', displayName: null } },
      ],
    })
    expect(screen.getByText(/formatted:2024-01-15.*RES-001/)).toBeInTheDocument()
  })

  // ── Quick complete button (normal state) ──────────────────────────────────

  it('shows quick-complete button when task is not completed and not in decision state', () => {
    renderCard({ isCompleted: false, currentStatus: 'IDLE' })
    expect(screen.getByRole('button', { name: /Erledigt/ })).toBeInTheDocument()
  })

  it('calls onQuickComplete with task id when button clicked', () => {
    const onQuickComplete = vi.fn()
    renderCard({ isCompleted: false, currentStatus: 'IDLE' }, false, onQuickComplete)
    fireEvent.click(screen.getByRole('button'))
    expect(onQuickComplete).toHaveBeenCalledWith('task-1')
  })

  it('disables quick-complete button when isCompleting is true', () => {
    renderCard({ isCompleted: false, currentStatus: 'IDLE' }, true)
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('shows "..." when isCompleting is true', () => {
    renderCard({ isCompleted: false, currentStatus: 'IDLE' }, true)
    expect(screen.getByText('...')).toBeInTheDocument()
  })

  it('hides quick-complete button when task is already completed', () => {
    renderCard({ isCompleted: true, currentStatus: 'IDLE' })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  // ── Needs-decision state ──────────────────────────────────────────────────

  it('shows "Details" link instead of complete button when NEEDS_ATTENTION', () => {
    renderCard({ currentStatus: 'NEEDS_ATTENTION', isCompleted: false })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    const links = screen.getAllByRole('link')
    const detailsLink = links.find((l) => l.textContent === 'Details')
    expect(detailsLink).toBeDefined()
    expect(detailsLink).toHaveAttribute('href', '/portal/chores/task-1')
  })

  it('shows "Details" link instead of complete button when REQUESTED', () => {
    renderCard({ currentStatus: 'REQUESTED', isCompleted: false })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    const links = screen.getAllByRole('link')
    const detailsLink = links.find((l) => l.textContent === 'Details')
    expect(detailsLink).toBeDefined()
  })

  it('shows open-task hint text when status requires decision', () => {
    renderCard({ currentStatus: 'NEEDS_ATTENTION', isCompleted: false })
    expect(screen.getByText(/Empfohlen: Aufgabe öffnen/)).toBeInTheDocument()
  })

  it('hides open-task hint text for IDLE status', () => {
    renderCard({ currentStatus: 'IDLE' })
    expect(screen.queryByText(/Empfohlen: Aufgabe öffnen/)).not.toBeInTheDocument()
  })
})
