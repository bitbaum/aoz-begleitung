import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { AddApplicantForm } from '../AddApplicantForm'
import { residentOptionLabel } from '@/lib/utils/resident-name'

vi.mock('@/lib/actions/opportunities', async () => ({ addApplicant: vi.fn(async () => ({})) }))

describe('«Person zuordnen»', () => {
  it('starts with nobody chosen, so one press cannot attach whoever sorts first', () => {
    // Live 2026-10-02: no empty option, so the browser pre-selected Max and
    // «Speichern» attached him to a listing nobody meant him for.
    render(
      <AddApplicantForm
        opportunityId="opp-1"
        people={{
          set: 'people:in-care',
          searched: false,
          options: [
            { id: 'alex', label: 'Max' },
            { id: 'bea', label: 'Bea' },
            { id: 'cem', label: 'Cem' },
          ],
        }}
        without={['cem']}
      />,
    )
    const select = screen.getByRole('combobox') as HTMLSelectElement
    expect(select.value).toBe('')
    expect(select).toBeRequired()
    // Cem is on the listing already and is not offered again.
    expect([...select.options].map((option) => option.value)).toEqual(['', 'alex', 'bea'])
  })

  it('marks a placeholder profile in the option text', () => {
    expect(residentOptionLabel({ code: 'KL-1', displayName: 'Amir', isPlaceholder: true })).toBe(
      'Amir · Platzhalter',
    )
    expect(residentOptionLabel({ code: 'KL-2', displayName: 'Erika', isPlaceholder: false })).toBe(
      'Erika',
    )
  })
})
