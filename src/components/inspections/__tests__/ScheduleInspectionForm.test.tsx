/**
 * Rescheduling keeps the booked inspector chosen (live 2026-12-08: after a
 * save the select fell back to "Bitte wählen" while the dates were kept).
 */
import { render, screen } from '@testing-library/react'

vi.mock('@/lib/actions/inspections', () => ({ scheduleInspection: vi.fn() }))

import { ScheduleInspectionForm } from '../ScheduleInspectionForm'

const INSPECTORS = [
  { id: 'i-1', name: 'Mira Keller' },
  { id: 'i-2', name: 'Tom Graf' },
]

function form(inspectorId: string | null) {
  return (
    <ScheduleInspectionForm
      inspectionId="insp-1"
      inspectors={INSPECTORS}
      rescheduling={inspectorId !== null}
      current={{ inspectorId, from: '2026-12-10T09:00', until: '2026-12-10T10:00' }}
    />
  )
}

describe('ScheduleInspectionForm', () => {
  it('preselects the booked inspector', () => {
    render(form('i-2'))
    expect((screen.getByLabelText(/Inspektor/i) as HTMLSelectElement).value).toBe('i-2')
  })

  it('after the FIRST booking (no inspector → booked) the booked one is shown', () => {
    // The live bug: the form stayed mounted across the save, so a
    // `defaultValue` that changed from '' to the inspector never applied.
    const { rerender } = render(form(null))
    rerender(form('i-2'))
    expect((screen.getByLabelText(/Inspektor/i) as HTMLSelectElement).value).toBe('i-2')
  })

  it('follows a new booking from the server', () => {
    const { rerender } = render(form('i-1'))
    rerender(form('i-2'))
    expect((screen.getByLabelText(/Inspektor/i) as HTMLSelectElement).value).toBe('i-2')
  })

  it('an unbooked inspection asks for a choice', () => {
    render(form(null))
    expect((screen.getByLabelText(/Inspektor/i) as HTMLSelectElement).value).toBe('')
  })
})
