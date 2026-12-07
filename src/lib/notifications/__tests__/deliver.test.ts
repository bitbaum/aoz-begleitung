/** One personal mail, at most once, to a person who still wants it. */
const optOutRow = vi.fn()
const claimReturning = vi.fn()
const deleteWhere = vi.fn()
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: {
    query: { notificationOptOut: { findFirst: () => optOutRow() } },
    insert: () => ({
      values: () => ({ onConflictDoNothing: () => ({ returning: () => claimReturning() }) }),
    }),
    delete: () => ({ where: (...a: unknown[]) => deleteWhere(...a) }),
  },
}))
const address = vi.fn()
vi.mock('../recipients', () => ({ accountEmailFor: () => address() }))
const send = vi.fn()
vi.mock('@/lib/email/service', () => ({ sendEmail: (...a: unknown[]) => send(...a) }))

import { deliverPersonal, type PersonalMail } from '../deliver'

const MAIL: PersonalMail = {
  subscriber: { kind: 'resident', id: 'r1' },
  list: 'expiry',
  periodKey: 'permit:f1:30',
  subject: 'Erinnerung aus Ihrem Portal',
  content: { lang: 'de', preheader: 'p', heading: 'h', blocks: [], footer: { reason: 'r' } },
  unsubscribeLabel: 'Abbestellen',
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.BETTER_AUTH_SECRET = 'synthetic'.padEnd(40, '-')
  process.env.NEXT_PUBLIC_APP_URL = 'https://aoz.example.test'
  optOutRow.mockResolvedValue(undefined)
  address.mockResolvedValue('selam@example.ch')
  claimReturning.mockResolvedValue([{ id: 'd1' }])
  send.mockResolvedValue(true)
})

it('sends with a working unsubscribe link and the one-click headers', async () => {
  expect(await deliverPersonal(MAIL)).toBe('sent')
  const [to, subject, html, extras] = send.mock.calls[0]
  expect(to).toEqual(['selam@example.ch'])
  expect(subject).toBe(MAIL.subject)
  expect(html).toContain('/abmelden?t=')
  expect(extras.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
})

it('a person who left the list gets nothing', async () => {
  optOutRow.mockResolvedValue({ id: 'o1' })
  expect(await deliverPersonal(MAIL)).toBe('opted_out')
  expect(send).not.toHaveBeenCalled()
})

it('no confirmed address (or a simulated person) gets nothing', async () => {
  address.mockResolvedValue(null)
  expect(await deliverPersonal(MAIL)).toBe('no_address')
  expect(send).not.toHaveBeenCalled()
})

it('a second run for the same period sends nothing', async () => {
  claimReturning.mockResolvedValue([])
  expect(await deliverPersonal(MAIL)).toBe('already_sent')
  expect(send).not.toHaveBeenCalled()
})

it('a failed send gives the claim back for tomorrow', async () => {
  send.mockResolvedValue(false)
  expect(await deliverPersonal(MAIL)).toBe('failed')
  expect(deleteWhere).toHaveBeenCalledTimes(1)
})

it('a local http server still sends, with the footer link but no one-click header', async () => {
  process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000'
  expect(await deliverPersonal(MAIL)).toBe('sent')
  expect(send.mock.calls[0][3].headers).toBeUndefined()
})
