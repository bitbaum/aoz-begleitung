import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PortalVisitNoticeCard } from '../PortalHousingOpsCards'
import { formatWindow } from '@/lib/housing-ops/format'

const labels = { title: 'Besuch', intro: 'i', when: 'Wann', who: 'Wer', why: 'Warum', access: 'a' }

describe('announced visit card', () => {
  it('says the window in words, in body type — not digits in the monospace face', () => {
    const when = formatWindow(
      new Date('2026-12-10T09:00:00Z'),
      new Date('2026-12-10T10:00:00Z'),
      'de',
    )
    render(
      <PortalVisitNoticeCard visits={[{ id: 'v', when, who: 'x', why: 'y' }]} labels={labels} />,
    )
    const value = screen.getByText('Do., 10. Dez. 2026, 10:00–11:00 Uhr')
    expect(value).not.toHaveClass('numeric')
    expect(value).not.toHaveClass('font-mono')
  })
})
