vi.mock('@/lib/db', () => ({ db: {} }))

import { startSteps } from '../start'

const empty = { colleagues: 0, homes: 0, clients: 0, onBoard: 0, positions: 0 }

describe('the first steps of a new installation', () => {
  it('go team, homes, clients, positions', () => {
    expect(startSteps(empty).map((step) => step.id)).toEqual([
      'start-team',
      'start-homes',
      'start-clients',
      'start-positions',
    ])
  })

  it('disappear one by one, without anybody ticking them', () => {
    expect(startSteps({ ...empty, colleagues: 1, homes: 2 }).map((step) => step.id)).toEqual([
      'start-clients',
      'start-positions',
    ])
    const running = { colleagues: 1, homes: 1, clients: 1, onBoard: 1, positions: 1 }
    expect(startSteps(running)).toEqual([])
    expect(startSteps({ ...running, onBoard: 0 }).map((step) => step.id)).toEqual(['start-access'])
  })
})
