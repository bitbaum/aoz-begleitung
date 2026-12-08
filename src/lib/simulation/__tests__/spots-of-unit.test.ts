/** A spot named by a write must be a spot OF the unit the write asserted. */
const spotRow = vi.fn()
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: { query: { placementSpot: { findFirst: () => spotRow() } } },
}))

import { assertSpotsOfUnit, WorldMismatchError } from '../world'

describe('assertSpotsOfUnit', () => {
  beforeEach(() => spotRow.mockReset())

  it('passes for a spot of the unit, and skips empty ids', async () => {
    spotRow.mockResolvedValue({ housingUnitId: 'u-1' })
    await expect(assertSpotsOfUnit('u-1', ['s-1', null, undefined, ''])).resolves.toBeUndefined()
    expect(spotRow).toHaveBeenCalledTimes(1)
  })

  it('refuses a spot of another unit (a /demo flat’s room on a real ticket)', async () => {
    spotRow.mockResolvedValue({ housingUnitId: 'u-demo' })
    await expect(assertSpotsOfUnit('u-1', ['s-9'])).rejects.toBeInstanceOf(WorldMismatchError)
  })

  it('refuses an unknown spot', async () => {
    spotRow.mockResolvedValue(undefined)
    await expect(assertSpotsOfUnit('u-1', ['nope'])).rejects.toBeInstanceOf(WorldMismatchError)
  })
})
