import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ResidentReportItem } from '../ResidentReportItem'
import type { ResidentReport } from '@/lib/reports/resident-reports'

const long = 'Die Heizung im Zimmer macht seit Tagen ein lautes Geräusch. '.repeat(6).trim()
const report: ResidentReport = {
  id: 'r1',
  kind: 'MAINTENANCE',
  title: 'Heizung',
  description: long,
  reportedAt: new Date('2026-12-01'),
  isDone: false,
  answer: 'Der Hauswart kommt am Donnerstag. '.repeat(5).trim(),
}

describe('ResidentReportItem on the dashboard (truncate)', () => {
  it('clamps the description to two lines with CSS, keeping the whole text', () => {
    render(<ResidentReportItem report={report} truncate />)
    const text = screen.getByText(long)
    expect(text.className).toContain('line-clamp-2')
  })

  it('puts the status badge on its own line, not beside the text', () => {
    const { container } = render(<ResidentReportItem report={report} truncate />)
    const badge = container.querySelector('.badge')!
    expect(badge).not.toBeNull()
    // Its own block, holding nothing but the badge.
    expect(badge.parentElement!.children).toHaveLength(1)
    expect(badge.parentElement!.textContent).toBe(badge.textContent)
    expect(badge.closest('.flex')).toBeNull()
  })

  it('clamps a long staff answer too', () => {
    render(<ResidentReportItem report={report} truncate />)
    expect(screen.getByText(report.answer!).className).toContain('line-clamp-3')
  })
})

describe('ResidentReportItem on the full page', () => {
  it('shows everything, unclamped', () => {
    render(<ResidentReportItem report={report} />)
    expect(screen.getByText(long).className).not.toContain('line-clamp')
    expect(screen.getByText(report.answer!).className).not.toContain('line-clamp')
  })
})
