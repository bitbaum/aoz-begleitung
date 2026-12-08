import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PortalPillarDirectory } from '../PortalPillarDirectory'
import { createTranslator } from '@/lib/i18n'

describe('PortalPillarDirectory', () => {
  it('is collapsed by default: open, it repeated the navigation at the foot of home', () => {
    const { container } = render(<PortalPillarDirectory t={createTranslator('de')} placed />)
    const details = container.querySelector('details')
    expect(details).not.toBeNull()
    expect(details!.open).toBe(false)
    expect(details!.querySelector('summary')!.textContent).toBe('Alle Bereiche')
    // Still every destination, one tap away.
    expect(details!.querySelectorAll('a').length).toBeGreaterThan(5)
  })
})
