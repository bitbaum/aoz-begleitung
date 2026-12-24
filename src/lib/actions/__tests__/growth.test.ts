import { sendLetter } from '../growth'

const { send, log, insert, seller } = vi.hoisted(() => ({
  send: vi.fn(),
  log: vi.fn(),
  insert: vi.fn(),
  seller: vi.fn(),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('404')
  },
  redirect: (to: string) => {
    throw new Error(`to ${to}`)
  },
}))
vi.mock('@/lib/auth', () => ({
  requirePermission: async () => ({ id: 'u1', name: 'Kim "K" Muster\n' }),
}))
vi.mock('@/lib/office/seller', () => ({ isSeller: seller }))
vi.mock('@/lib/office/growth', () => ({ prospects: async () => [{ id: 'operator' }] }))
vi.mock('@/lib/notifications/recipients', () => ({
  accountEmailFor: async () => 'kim@example.test',
}))
vi.mock('@/lib/email', () => ({ sendEmail: send }))
vi.mock('@/lib/email/config', () => ({ EMAIL_CONFIG: { fromAddress: 'post@example.test' } }))
vi.mock('@/lib/db', () => ({
  growthEvent: {},
  growthProspect: {},
  db: {
    query: { growthEvent: { findMany: log } },
    insert: () => ({ values: insert }),
  },
}))

function letterForm(fields: Record<string, string> = {}) {
  const form = new FormData()
  const all = {
    id: 'operator',
    step: '0',
    to: 'leitung@example.test',
    subject: 'Kurz ansehen',
    body: 'Guten Tag <b\nhttps://demo.example',
    ...fields,
  }
  for (const [name, value] of Object.entries(all)) form.set(name, value)
  return form
}

beforeEach(() => {
  vi.clearAllMocks()
  seller.mockResolvedValue(true)
  log.mockResolvedValue([])
  send.mockResolvedValue(true)
})

it("goes out under the sender's own name, answers come back to them, and it is noted", async () => {
  await expect(sendLetter(null, letterForm())).rejects.toThrow('to /manage/growth?notice=sent')
  const [to, , html, extras] = send.mock.calls[0]
  expect(to).toEqual(['leitung@example.test'])
  expect(html).toContain('&lt;b')
  expect(extras).toMatchObject({
    from: 'Kim K Muster <post@example.test>',
    replyTo: 'kim@example.test',
  })
  expect(insert.mock.calls.map(([row]) => row.kind)).toEqual(['address', 'sent'])
})

it('the same letter never goes twice', async () => {
  log.mockResolvedValue([{ kind: 'sent', at: new Date() }])
  expect(await sendLetter(null, letterForm())).toMatchObject({ ok: false })
  expect(send).not.toHaveBeenCalled()
})

it('a letter that did not go out is not noted as sent', async () => {
  send.mockResolvedValue(false)
  expect(await sendLetter(null, letterForm())).toMatchObject({ ok: false })
  expect(insert).not.toHaveBeenCalled()
})

it.each([
  ['an open gap', { body: 'Passwort: {password} https://demo.example' }],
  ['several addresses', { to: 'a@example.test, b@example.test' }],
  ['an unknown organisation', { id: 'nobody' }],
])('refuses %s', async (_what, fields) => {
  expect(await sendLetter(null, letterForm(fields))).toMatchObject({ ok: false })
  expect(send).not.toHaveBeenCalled()
})

it('is not there for an administrator who does not sell', async () => {
  seller.mockResolvedValue(false)
  await expect(sendLetter(null, letterForm())).rejects.toThrow('404')
})
