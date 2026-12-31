import { withAdvisoryLock } from '../lock'

const query = vi.fn()
const release = vi.fn()
const connect = vi.fn(async () => ({ query, release }))
vi.mock('../index', async () => ({ db: { $client: { connect: () => connect() } } }))

const sqlOf = (call: number) => String(query.mock.calls[call]?.[0])

beforeEach(() => {
  vi.clearAllMocks()
  query.mockResolvedValue({ rows: [{ ok: true }] })
})

describe('one run at a time', () => {
  it('takes and gives back the lock on the same connection', async () => {
    await expect(withAdvisoryLock(7, async () => 'done')).resolves.toBe('done')

    expect(connect).toHaveBeenCalledTimes(1)
    expect(sqlOf(0)).toContain('pg_try_advisory_lock')
    expect(sqlOf(1)).toContain('pg_advisory_unlock')
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('does no work while another run holds the lock, and unlocks nothing', async () => {
    query.mockResolvedValue({ rows: [{ ok: false }] })
    const work = vi.fn()

    await expect(withAdvisoryLock(7, work)).resolves.toBeNull()

    expect(work).not.toHaveBeenCalled()
    expect(query).toHaveBeenCalledTimes(1)
    expect(release).toHaveBeenCalledTimes(1)
  })

  it('gives the lock back when the work fails', async () => {
    await expect(
      withAdvisoryLock(7, async () => {
        throw new Error('broken')
      }),
    ).rejects.toThrow('broken')

    expect(sqlOf(1)).toContain('pg_advisory_unlock')
    expect(release).toHaveBeenCalledTimes(1)
  })
})
