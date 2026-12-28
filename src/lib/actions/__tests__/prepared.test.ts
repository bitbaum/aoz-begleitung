import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  prepareStep: vi.fn(),
  appendMessage: vi.fn(),
  claim: vi.fn(),
  move: vi.fn(),
  putOff: vi.fn(),
  rewrite: vi.fn(),
}))
vi.mock('@/lib/auth', () => ({ getCurrentUser: mocks.user }))
vi.mock('@/lib/prepared/load', () => ({ prepareStep: mocks.prepareStep }))
vi.mock('@/lib/messaging/queries', () => ({
  appendMessage: mocks.appendMessage,
  getOrCreateThread: async () => ({ id: 'thread' }),
}))
vi.mock('@/lib/actions/opportunities', () => ({
  claimApplication: mocks.claim,
  changeApplicationStage: mocks.move,
}))
vi.mock('@/lib/actions/goals', () => ({ takeGoal: vi.fn() }))
vi.mock('@/lib/next/put-off', () => ({ putOff: mocks.putOff }))
vi.mock('@/lib/ai/drafts', () => ({ rewriteDraft: mocks.rewrite }))
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { markPreparedSent, rewritePrepared, sendPrepared } from '../prepared'

const message = (effect: object) => ({
  prepared: { kind: 'message', stepId: 'quiet:app', to: 'Selam', asked: [], ai: false },
  effect,
  thread: { residentId: 'res', desk: 'JOB' },
})
const mail = (effect: object) => ({
  prepared: { kind: 'mail', stepId: 'quiet:app', toName: 'Betrieb', about: 'Selam', ai: false },
  effect,
  thread: null,
})

describe('saying yes to prepared work', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.user.mockResolvedValue({ id: 'coach', name: 'Franziska' })
    mocks.appendMessage.mockResolvedValue({ id: 'message' })
    mocks.move.mockResolvedValue({})
  })

  it('sends nothing for somebody who may not, or when it is no longer there', async () => {
    mocks.prepareStep.mockResolvedValue(null)
    expect((await sendPrepared({ stepId: 'quiet:app', text: 'Hallo' })).ok).toBe(false)
    mocks.user.mockResolvedValue(null)
    expect((await sendPrepared({ stepId: 'quiet:app', text: 'Hallo' })).ok).toBe(false)
    expect((await markPreparedSent('quiet:app')).ok).toBe(false)
    expect(mocks.appendMessage).not.toHaveBeenCalled()
  })

  it('writes nothing when taking the request is refused', async () => {
    mocks.prepareStep.mockResolvedValue(message({ kind: 'claim', applicationId: 'app' }))
    mocks.claim.mockRejectedValueOnce(new Error('taken'))
    expect((await sendPrepared({ stepId: 'request:app', text: 'Hallo' })).ok).toBe(false)
    expect(mocks.appendMessage).not.toHaveBeenCalled()
  })

  it('sends both languages as one message and asks again in a week', async () => {
    mocks.prepareStep.mockResolvedValue(message({ kind: 'asked' }))
    const answer = await sendPrepared({ stepId: 'quiet:app', text: 'Hallo', translation: 'Hello' })
    expect(answer).toEqual({ ok: true, message: 'Gesendet an Selam.' })
    expect(mocks.appendMessage.mock.calls[0][0].body).toMatch(/^Hallo[\s\S]+Hello$/)
    expect(mocks.putOff).toHaveBeenCalledWith('coach', 'quiet:app', 7)
    expect(mocks.putOff).toHaveBeenCalledWith('coach', 'clientMoves:app', 7)
  })

  it('moves an application on only once the letter is out', async () => {
    mocks.prepareStep.mockResolvedValue(mail({ kind: 'applied', applicationId: 'app' }))
    expect((await markPreparedSent('quiet:app')).ok).toBe(true)
    const data = mocks.move.mock.calls[0][1] as FormData
    expect(Object.fromEntries(data)).toEqual({ applicationId: 'app', stage: 'APPLIED' })
    mocks.move.mockResolvedValue({ error: 'Nein' })
    expect(await markPreparedSent('quiet:app')).toEqual({ ok: false, error: 'Nein' })
  })

  it('never asks AI where it is off, whatever the browser says', async () => {
    mocks.prepareStep.mockResolvedValue(message({ kind: 'asked' }))
    const answer = await rewritePrepared({ stepId: 'quiet:app', wish: 'shorter', text: 'Hallo' })
    expect(answer.ok).toBe(false)
    expect(mocks.rewrite).not.toHaveBeenCalled()
  })
})
