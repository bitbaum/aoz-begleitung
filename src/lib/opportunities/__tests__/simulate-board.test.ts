import { simulateBoard } from '../../../../scripts/db/simulation/board'

describe('board simulation hook', () => {
  it('writes nothing: real listings stay real', async () => {
    const db = new Proxy(
      {},
      {
        get() {
          throw new Error('the board simulation must not touch the database')
        },
      },
    )
    const result = await simulateBoard({ db, residents: [{ id: 'r1', isSimulated: true }] })
    expect(result.written).toBe(0)
    expect(result.reason).toMatch(/real/i)
  })
})
