/**
 * Who sees a post: world, hidden, own flat, open-and-current, reach.
 * The board, the claim, the report and the photo route all ask this one rule.
 */
import { residentCanSeePost, type MarketplaceViewer, type VisiblePostFacts } from '../visibility'

const now = new Date('2026-12-08T10:00:00Z')
const later = new Date('2026-12-30T10:00:00Z')

const viewer: MarketplaceViewer = {
  residentId: 'me',
  housingUnitId: 'unit-a1',
  buildingCode: 'HAUS-A',
  isSimulated: false,
}

function post(overrides: Partial<VisiblePostFacts> = {}): VisiblePostFacts {
  return {
    postedById: 'other',
    claimedById: null,
    housingUnitId: 'unit-b1',
    buildingCode: 'HAUS-B',
    isSimulated: false,
    hiddenByStaff: false,
    status: 'OPEN',
    expiresAt: later,
    reach: 'ORGANISATION',
    ...overrides,
  }
}

describe('worlds never mix', () => {
  it('hides a simulated post from a real resident', () => {
    expect(residentCanSeePost(viewer, post({ isSimulated: true }), now)).toBe(false)
  })

  it('hides a real post from a simulated persona, even one from "their" flat', () => {
    const persona = { ...viewer, isSimulated: true }
    expect(residentCanSeePost(persona, post(), now)).toBe(false)
    expect(residentCanSeePost(persona, post({ housingUnitId: 'unit-a1' }), now)).toBe(false)
    expect(residentCanSeePost(persona, post({ isSimulated: true }), now)).toBe(true)
  })
})

describe('reach', () => {
  it('everyone sees an organisation-wide post', () => {
    expect(residentCanSeePost(viewer, post(), now)).toBe(true)
  })

  it('a building post reaches the same building only', () => {
    expect(residentCanSeePost(viewer, post({ reach: 'BUILDING' }), now)).toBe(false)
    expect(
      residentCanSeePost(viewer, post({ reach: 'BUILDING', buildingCode: 'HAUS-A' }), now),
    ).toBe(true)
  })

  it('two flats without a building code are not "the same building"', () => {
    const noBuilding = { ...viewer, buildingCode: null }
    expect(
      residentCanSeePost(noBuilding, post({ reach: 'BUILDING', buildingCode: null }), now),
    ).toBe(false)
  })

  it('a flat post reaches the flat only', () => {
    expect(residentCanSeePost(viewer, post({ reach: 'UNIT', buildingCode: 'HAUS-A' }), now)).toBe(
      false,
    )
    expect(residentCanSeePost(viewer, post({ reach: 'UNIT', housingUnitId: 'unit-a1' }), now)).toBe(
      true,
    )
  })
})

describe('only what one can act on', () => {
  it('hides another flat’s claimed, closed or expired posts', () => {
    expect(residentCanSeePost(viewer, post({ status: 'CLAIMED' }), now)).toBe(false)
    expect(residentCanSeePost(viewer, post({ status: 'CLOSED' }), now)).toBe(false)
    expect(residentCanSeePost(viewer, post({ expiresAt: now }), now)).toBe(false)
  })

  it('keeps the own flat’s record in every state', () => {
    const own = { housingUnitId: 'unit-a1' }
    expect(residentCanSeePost(viewer, post({ ...own, status: 'CLOSED' }), now)).toBe(true)
    expect(residentCanSeePost(viewer, post({ ...own, expiresAt: now }), now)).toBe(true)
  })

  it('shows the claimer the post they claimed, wherever it is', () => {
    expect(
      residentCanSeePost(
        viewer,
        post({ status: 'CLAIMED', claimedById: 'me', reach: 'UNIT' }),
        now,
      ),
    ).toBe(true)
  })
})

describe('hidden by staff', () => {
  it('reaches only the poster and the claimer', () => {
    expect(residentCanSeePost(viewer, post({ hiddenByStaff: true }), now)).toBe(false)
    expect(
      residentCanSeePost(viewer, post({ hiddenByStaff: true, housingUnitId: 'unit-a1' }), now),
    ).toBe(false)
    expect(residentCanSeePost(viewer, post({ hiddenByStaff: true, postedById: 'me' }), now)).toBe(
      true,
    )
  })
})
