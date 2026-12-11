/**
 * Standing-task routes: edit/archive a task, answer a swap, "Diesmal nicht",
 * "abwesend bis …". The rules live in lib/chores (tested there); these pin who
 * may call what, and that the route always scopes to the caller's own flat.
 */
import { NextRequest } from 'next/server'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'

const auth = vi.fn()
vi.mock('@/lib/portal-auth', () => ({ getPortalAuth: () => auth() }))

const findTask = vi.fn()
vi.mock('@/lib/db', async () => ({
  ...(await vi.importActual<typeof import('@/lib/db')>('@/lib/db')),
  db: { query: { householdTask: { findFirst: (...a: unknown[]) => findTask(...a) } } },
}))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: { errorWithCause: vi.fn() } }))

const editTask = vi.fn()
const archiveTask = vi.fn()
const answerSwap = vi.fn()
const exemptFromRound = vi.fn()
const addPause = vi.fn()
const endPause = vi.fn()
vi.mock('@/lib/chores/edit', async () => {
  const actual = await vi.importActual<typeof import('@/lib/chores/edit')>('@/lib/chores/edit')
  return {
    EditRefused: actual.EditRefused,
    editTask: (...a: unknown[]) => editTask(...a),
    archiveTask: (...a: unknown[]) => archiveTask(...a),
    answerSwap: (...a: unknown[]) => answerSwap(...a),
    exemptFromRound: (...a: unknown[]) => exemptFromRound(...a),
    addPause: (...a: unknown[]) => addPause(...a),
    endPause: (...a: unknown[]) => endPause(...a),
  }
})

import { EditRefused } from '@/lib/chores/edit'
import { PATCH, DELETE } from '../chores/[id]/route'
import { POST as answer } from '../chores/[id]/request/[requestId]/route'
import { POST as exempt } from '../chores/[id]/exempt/route'
import { POST as pause } from '../chores/pauses/route'

const ME = {
  resident: { id: 'res-1', code: 'RES-1' },
  placement: { id: 'p1', housingUnitId: 'hu-1' },
}
const json = (url: string, body: unknown, method = 'POST') =>
  new NextRequest(url, {
    method,
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
const params = <T>(value: T) => ({ params: Promise.resolve(value) })

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue(ME)
})

describe('PATCH /api/portal/chores/[id]', () => {
  it('signed out: 401', async () => {
    auth.mockResolvedValue(null)
    const res = await PATCH(
      json('http://x/api/portal/chores/t1', {}, 'PATCH'),
      params({ id: 't1' }),
    )
    expect(res.status).toBe(401)
  })

  it('a task outside the caller’s flat (or archived) is 404 and nothing is edited', async () => {
    findTask.mockResolvedValue(undefined)
    const res = await PATCH(
      json('http://x/api/portal/chores/t1', { title: 'X' }, 'PATCH'),
      params({ id: 't1' }),
    )
    expect(res.status).toBe(404)
    expect(editTask).not.toHaveBeenCalled()
  })

  it('rejects an unknown field or a malformed rhythm', async () => {
    findTask.mockResolvedValue({ id: 't1', housingUnitId: 'hu-1' })
    for (const body of [{ housingUnitId: 'other' }, { frequency: { kind: 'often' } }]) {
      const res = await PATCH(json('http://x', body, 'PATCH'), params({ id: 't1' }))
      expect(res.status).toBe(400)
    }
    expect(editTask).not.toHaveBeenCalled()
  })

  it('edits with the caller as the recorded author', async () => {
    const task = { id: 't1', housingUnitId: 'hu-1' }
    findTask.mockResolvedValue(task)
    editTask.mockResolvedValue({ changed: ['frequency'] })
    const res = await PATCH(
      json('http://x', { frequency: { kind: 'weekdays', days: [2, 5] } }, 'PATCH'),
      params({ id: 't1' }),
    )
    expect(res.status).toBe(200)
    expect(editTask).toHaveBeenCalledWith(
      task,
      { frequency: { kind: 'weekdays', days: [2, 5] } },
      { residentId: 'res-1' },
    )
  })

  it('naming somebody who does not live there is refused', async () => {
    findTask.mockResolvedValue({ id: 't1', housingUnitId: 'hu-1' })
    editTask.mockRejectedValue(new EditRefused('participant'))
    const res = await PATCH(
      json('http://x', { participantIds: ['stranger'] }, 'PATCH'),
      params({ id: 't1' }),
    )
    expect(res.status).toBe(400)
  })
})

describe('DELETE /api/portal/chores/[id]', () => {
  it('archives, never deletes', async () => {
    const task = { id: 't1', housingUnitId: 'hu-1' }
    findTask.mockResolvedValue(task)
    const res = await DELETE(
      new NextRequest('http://x', { method: 'DELETE' }),
      params({ id: 't1' }),
    )
    expect(res.status).toBe(200)
    expect(archiveTask).toHaveBeenCalledWith(task, { residentId: 'res-1' })
  })
})

describe('answering a swap', () => {
  it('a task of another flat is 404', async () => {
    findTask.mockResolvedValue(undefined)
    const res = await answer(
      json('http://x', { answer: 'accept' }),
      params({ id: 't1', requestId: 'q1' }),
    )
    expect(res.status).toBe(404)
    expect(answerSwap).not.toHaveBeenCalled()
  })

  it('an ask not addressed to the caller is 403', async () => {
    findTask.mockResolvedValue({ id: 't1' })
    answerSwap.mockRejectedValue(new EditRefused('not-yours'))
    const res = await answer(
      json('http://x', { answer: 'accept' }),
      params({ id: 't1', requestId: 'q1' }),
    )
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS)
  })

  it('accepting passes the caller and their flat', async () => {
    findTask.mockResolvedValue({ id: 't1' })
    answerSwap.mockResolvedValue('accepted')
    const res = await answer(
      json('http://x', { answer: 'accept' }),
      params({ id: 't1', requestId: 'q1' }),
    )
    expect(res.status).toBe(200)
    expect(answerSwap).toHaveBeenCalledWith('q1', 't1', 'hu-1', 'res-1', 'accept')
  })
})

describe('"Diesmal nicht"', () => {
  it('only for a round the caller holds, in their flat', async () => {
    exemptFromRound.mockRejectedValue(new EditRefused('no-round'))
    const res = await exempt(json('http://x', { roundId: 'r1' }), params({ id: 't1' }))
    expect(res.status).toBe(403)
    expect(exemptFromRound).toHaveBeenCalledWith('r1', 'hu-1', 'res-1', { residentId: 'res-1' })
  })
})

describe('"abwesend bis …"', () => {
  it('a resident cannot put a flatmate on leave', async () => {
    const res = await pause(
      json('http://x', { residentId: 'res-2', startsOn: '2026-12-10', endsOn: '2026-12-20' }),
    )
    expect(res.status).toBe(400)
    expect(addPause).not.toHaveBeenCalled()
  })

  it('an end before the start is refused', async () => {
    const res = await pause(json('http://x', { startsOn: '2026-12-20', endsOn: '2026-12-10' }))
    expect(res.status).toBe(400)
  })

  it('sets the caller’s own pause in their own flat', async () => {
    const res = await pause(json('http://x', { startsOn: '2026-12-10', endsOn: '2026-12-20' }))
    expect(res.status).toBe(200)
    expect(addPause).toHaveBeenCalledWith(
      'hu-1',
      { startsOn: '2026-12-10', endsOn: '2026-12-20', reason: 'AWAY', residentId: 'res-1' },
      { residentId: 'res-1' },
    )
  })
})
