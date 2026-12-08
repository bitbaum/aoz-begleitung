/**
 * The tandem message mail, through the real `deliverPersonal`: a burst sends
 * one mail per recipient per day, an opt-out sends nothing, a simulated
 * person is never mailed, and the subject never carries the message.
 */
const optedOut = new Set<string>()
const claimed = new Set<string>()
let lastClaim = ''
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: {
    query: {
      notificationOptOut: {
        findFirst: async () => (optedOut.size > 0 ? { id: 'o1' } : undefined),
      },
    },
    insert: () => ({
      values: (v: { subjectKind: string; subjectId: string; list: string; periodKey: string }) => {
        lastClaim = `${v.subjectKind}:${v.subjectId}:${v.list}:${v.periodKey}`
        return {
          onConflictDoNothing: () => ({
            returning: async () => {
              if (claimed.has(lastClaim)) return []
              claimed.add(lastClaim)
              return [{ id: lastClaim }]
            },
          }),
        }
      },
    }),
    delete: () => ({ where: async () => undefined }),
  },
}))
const address = vi.fn()
vi.mock('../recipients', () => ({ accountEmailFor: (...a: unknown[]) => address(...a) }))
const send = vi.fn()
vi.mock('@/lib/email/service', () => ({ sendEmail: (...a: unknown[]) => send(...a) }))

import { notifyTandemMessage, type TandemMailSubject } from '../tandem-messages'

const SUBJECT: TandemMailSubject = {
  id: 't1',
  status: 'ACTIVE',
  residentId: 'r1',
  volunteerId: 'v1',
  volunteerUserId: 'u1',
  residentSimulated: false,
  volunteerSimulated: false,
  residentLanguages: ['uk'],
  residentPlaceholder: false,
}
const DAY = new Date('2026-12-08T09:00:00Z')

beforeEach(() => {
  vi.clearAllMocks()
  optedOut.clear()
  claimed.clear()
  process.env.BETTER_AUTH_SECRET = 'synthetic'.padEnd(40, '-')
  process.env.NEXT_PUBLIC_APP_URL = 'https://aoz.example.test'
  address.mockResolvedValue('person@example.ch')
  send.mockResolvedValue(true)
})

it('a burst of messages sends one mail per recipient per day', async () => {
  const outcomes = []
  for (let i = 0; i < 5; i++) outcomes.push(await notifyTandemMessage(SUBJECT, 'CLIENT', DAY))
  expect(outcomes).toEqual(['sent', 'already_sent', 'already_sent', 'already_sent', 'already_sent'])
  expect(send).toHaveBeenCalledTimes(1)
  // The next day is a new period.
  expect(await notifyTandemMessage(SUBJECT, 'CLIENT', new Date('2026-12-09T09:00:00Z'))).toBe(
    'sent',
  )
})

it('each member has their own throttle', async () => {
  expect(await notifyTandemMessage(SUBJECT, 'CLIENT', DAY)).toBe('sent')
  expect(await notifyTandemMessage(SUBJECT, 'VOLUNTEER', DAY)).toBe('sent')
  expect(address.mock.calls.map(([s]) => s)).toEqual([
    { kind: 'staff', id: 'u1' },
    { kind: 'resident', id: 'r1' },
  ])
})

it('a person who left the tandem list gets nothing', async () => {
  optedOut.add('staff:u1:tandem')
  expect(await notifyTandemMessage(SUBJECT, 'CLIENT', DAY)).toBe('opted_out')
  expect(send).not.toHaveBeenCalled()
})

it('a simulated pair is never mailed — not even an address is looked up', async () => {
  const simulated = { ...SUBJECT, residentSimulated: true, volunteerSimulated: true }
  expect(await notifyTandemMessage(simulated, 'CLIENT', DAY)).toBe('skipped')
  expect(await notifyTandemMessage(simulated, 'VOLUNTEER', DAY)).toBe('skipped')
  expect(address).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})

it('a placeholder client is never mailed', async () => {
  expect(
    await notifyTandemMessage({ ...SUBJECT, residentPlaceholder: true }, 'VOLUNTEER', DAY),
  ).toBe('skipped')
  expect(send).not.toHaveBeenCalled()
})

it('the client is written to in their language; the volunteer in German', async () => {
  await notifyTandemMessage(SUBJECT, 'VOLUNTEER', DAY)
  await notifyTandemMessage(SUBJECT, 'CLIENT', DAY)
  const [[, clientSubject, clientHtml], [, volunteerSubject]] = send.mock.calls
  expect(clientSubject).toBe('Нове повідомлення у Вашому тандемі')
  expect(clientHtml).toContain('/portal/tandem')
  expect(volunteerSubject).toBe('Neue Nachricht in Ihrem Tandem')
})

it('the subject and body never carry the message itself', async () => {
  // The mail takes no message text at all — the signature is the guarantee;
  // pin that the words are the fixed notice.
  await notifyTandemMessage(SUBJECT, 'CLIENT', DAY)
  const [, subject, html] = send.mock.calls[0]
  expect(subject).toBe('Neue Nachricht in Ihrem Tandem')
  expect(html).toContain('/freiwillig/tandem/t1')
  expect(html).toContain('/abmelden?t=')
})
