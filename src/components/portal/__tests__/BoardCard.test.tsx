import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { de, type MessageKey } from '@/lib/i18n/dictionaries/de'
import { EligibilityNote } from '../EligibilityNote'
import { ListingTaskMix } from '../ListingTaskMix'

const t = (key: MessageKey) => de[key]

/** Live 390px review, 2026-12-08: the board card said the same thing twice. */
describe('board card: one permit statement', () => {
  it('without a letter, shows the listing’s own statement instead of the label — once', () => {
    render(
      <EligibilityNote
        t={t}
        label="NO_PERMIT"
        statement={{ text: 'Keine Bewilligung nötig', className: 'badge-active' }}
      />,
    )
    expect(screen.getByText('Keine Bewilligung nötig')).toBeInTheDocument()
    expect(screen.queryByText(de['board.eligNoPermit'])).toBeNull()
    expect(screen.getAllByText(de['board.checkFirst'])).toHaveLength(1)
  })

  it('with a letter, shows only the eligibility label', () => {
    render(<EligibilityNote t={t} label="NO_PERMIT" statement={null} />)
    expect(screen.getByText(de['board.eligNoPermit'])).toBeInTheDocument()
    expect(screen.getAllByText(de['board.checkFirst'])).toHaveLength(1)
  })
})

describe('board card: what the work is', () => {
  it('says "Auch dabei" once when every task shares it', () => {
    const { container } = render(
      <ListingTaskMix t={t} taskMix={{ KITCHEN: 'ALSO', CLEANING: 'ALSO', OFFICE: 'ALSO' }} />,
    )
    expect(container.querySelector('dl')).toBeNull()
    const sentence = container.querySelector('p.mt-1')!
    expect(sentence.textContent).toContain(de['opportunities.taskMixKitchen'])
    expect(sentence.textContent).toContain(de['opportunities.taskMixOffice'])
    // The share word appears exactly once.
    const share = sentence.querySelector('span')!.textContent!
    expect(sentence.textContent!.split(share).length - 1).toBe(1)
  })

  it('keeps a row per task when shares differ, the share on one line', () => {
    const { container } = render(
      <ListingTaskMix t={t} taskMix={{ KITCHEN: 'MAIN', CLEANING: 'ALSO' }} />,
    )
    const shares = container.querySelectorAll('dd')
    expect(shares).toHaveLength(2)
    for (const dd of shares) expect(dd.className).toMatch(/whitespace-nowrap/)
  })
})
