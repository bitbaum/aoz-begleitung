import '@testing-library/jest-dom/vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

import { render, screen } from '@testing-library/react'

import { ClientBoard, type ClientBoardItem } from '../ClientBoard'

/**
 * A seeded profile must say so on the list staff actually open. The page maps
 * its rows through `any`, which switches off the protection of the required
 * `isPlaceholder` field, so the mapping is pinned here as well.
 */

const ROOT = join(__dirname, '..', '..', '..', '..')

function client(overrides: Partial<ClientBoardItem> & { id: string }): ClientBoardItem {
  return {
    code: `KL-${overrides.id}`,
    displayName: null,
    isPlaceholder: false,
    ageRange: 'ADULT',
    gender: 'PREFER_NOT_SAY',
    status: 'PLACED',
    supportLevel: 'STANDARD',
    languages: [],
    createdAt: new Date('2026-09-08'),
    placements: [],
    careSeats: [],
    careAttributes: [],
    goals: [],
    incidentCount: 0,
    daysSinceCheckIn: null,
    checkInIntervalDays: 30,
    ...overrides,
  }
}

function board(clients: ClientBoardItem[]) {
  render(<ClientBoard clients={clients} viewerRole="BETREUUNG" />)
}

describe('the default board marks a placeholder', () => {
  it('marks a seeded profile', () => {
    board([client({ id: 'p1', displayName: 'Amir', isPlaceholder: true })])
    expect(screen.getByText('Platzhalter')).toBeInTheDocument()
  })

  it('leaves a real client unmarked', () => {
    board([client({ id: 'r1', displayName: 'Hana', isPlaceholder: false })])
    expect(screen.queryByText('Platzhalter')).not.toBeInTheDocument()
  })

  it('marks only the seeded one when both are shown', () => {
    board([
      client({ id: 'r1', displayName: 'Hana', isPlaceholder: false }),
      client({ id: 'p1', displayName: 'Amir', isPlaceholder: true }),
    ])
    expect(screen.getAllByText('Platzhalter')).toHaveLength(1)
  })
})

describe('the page carries it', () => {
  const source = (relative: string) => readFileSync(join(ROOT, relative), 'utf8')

  it('the page feeds the field to the board it casts to any', () => {
    // The cast cannot be relied on to carry it, so the mapping names it.
    expect(source('src/app/(admin)/residents/page.tsx')).toMatch(
      /isPlaceholder:\s*r\.isPlaceholder/,
    )
  })
})
