import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The portal home's order is its information hierarchy. At 390px it was
 * ~4800px tall and opened with the flat: the staff answer to a report and the
 * next appointment sat below the satisfaction rating, the housing card and the
 * care team (live review, 2026-12-08). What needs the reader now comes first,
 * then replies, then the flat and the team. The directory is the navigation's.
 *
 * The page is an async server component over the database, so the order is
 * read from where each card is rendered in its JSX.
 */
const source = readFileSync(path.resolve(__dirname, '../page.tsx'), 'utf8')
const body = source.slice(source.indexOf('return ('))
const at = (component: string) => {
  const i = body.indexOf(`<${component}`)
  if (i < 0) throw new Error(`${component} is not rendered on the portal home`)
  return i
}

describe('portal home order', () => {
  const now = [
    'PortalSurveyCard',
    'PortalVisitNoticeCard',
    'PortalMoveInCard',
    'PortalPendingChores',
    'PortalQuickActions',
  ]
  const replies = ['PortalAppointmentsCard', 'PortalReportsCard', 'PortalMarketplaceCard']
  const flat = ['SatisfactionRating', 'PortalExpensesCard', 'PortalTeamSheet']

  it('puts what needs the reader now before the replies', () => {
    for (const a of now)
      for (const b of replies) expect(at(a), `${a} before ${b}`).toBeLessThan(at(b))
  })

  it('puts the replies before the flat and the team', () => {
    for (const a of replies)
      for (const b of flat) expect(at(a), `${a} before ${b}`).toBeLessThan(at(b))
  })

  it('ends with what is on in the neighbourhood, and repeats no directory', () => {
    for (const a of [...now, ...replies, ...flat])
      expect(at(a)).toBeLessThan(at('PortalActivitiesCard'))
    expect(body).not.toContain('PortalPillarDirectory')
  })
})
