import { addPerson, logCall, logInterview, markProspect, sendLetter } from '../growth'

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
vi.mock('@/lib/office/growth', () => ({
  prospects: async () => [
    { id: 'operator' },
    { id: 'erika', known: { desk: 'sozialarbeit', address: 'du' } },
  ],
}))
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

describe('a call from the phone guide', () => {
  const callForm = (fields: Record<string, string>) => {
    const form = new FormData()
    for (const [name, value] of Object.entries({ id: 'operator', ...fields })) form.set(name, value)
    return form
  }

  it('is noted with its result, and moves the organisation', async () => {
    await expect(
      logCall(callForm({ outcome: 'meeting', note: ' Dienstag um zehn ' })),
    ).rejects.toThrow('to /manage/growth?notice=called&open=operator#p-operator')
    expect(insert.mock.calls.map(([row]) => [row.kind, row.data])).toEqual([
      ['called', { outcome: 'meeting', note: 'Dienstag um zehn' }],
      ['meeting', { via: 'call' }],
    ])
  })

  it('moves nothing when nobody answered', async () => {
    await expect(logCall(callForm({ outcome: 'unreached' }))).rejects.toThrow('notice=called')
    expect(insert).toHaveBeenCalledTimes(1)
  })

  it('refuses a result it does not know, and anybody who does not sell', async () => {
    await logCall(callForm({ outcome: 'sold' }))
    seller.mockResolvedValue(false)
    await expect(logCall(callForm({ outcome: 'no' }))).rejects.toThrow('404')
    expect(insert).not.toHaveBeenCalled()
  })
})

describe('somebody the seller knows', () => {
  const formOf = (fields: Record<string, string>) => {
    const form = new FormData()
    for (const [name, value] of Object.entries(fields)) form.set(name, value)
    return form
  }
  const person = {
    contactName: 'Erika',
    organisation: 'Muster',
    desk: 'sozialarbeit',
    address: 'du',
    email: '',
  }

  it('is added with what they work on, and not with something else', async () => {
    expect(await addPerson(null, formOf(person))).toEqual({ ok: true })
    expect(insert.mock.calls[0][0]).toMatchObject({ desk: 'sozialarbeit', email: null })
    expect(await addPerson(null, formOf({ ...person, desk: 'sonstwas' }))).toMatchObject({
      ok: false,
    })
    expect(insert).toHaveBeenCalledTimes(1)
  })

  it('may get an invitation without a link, a stranger may not', async () => {
    const fields = { body: 'Hättest du zwanzig Minuten?' }
    await expect(sendLetter(null, letterForm({ ...fields, id: 'erika' }))).rejects.toThrow('sent')
    expect(await sendLetter(null, letterForm(fields))).toMatchObject({ ok: false })
  })

  it('has a time to meet, kept as an instant', async () => {
    await expect(
      markProspect(formOf({ id: 'erika', kind: 'meeting', on: '2027-01-12T10:00' })),
    ).rejects.toThrow('to /manage/growth?open=erika#p-erika')
    expect(insert.mock.calls[0][0]).toMatchObject({
      kind: 'meeting',
      data: { on: '2027-01-12T09:00:00.000Z' },
    })
  })

  it('what they said is kept by question; an empty form and a stranger are not', async () => {
    const said = { 'note.day': 'Drei Listen', 'note.unknown': 'x', helps: 'yes' }
    await expect(logInterview(formOf({ id: 'erika', ...said }))).rejects.toThrow('notice=talked')
    expect(insert.mock.calls[0][0]).toMatchObject({
      kind: 'interviewed',
      data: { 'note.day': 'Drei Listen', helps: 'yes' },
    })
    await logInterview(formOf({ id: 'erika' }))
    await logInterview(formOf({ id: 'operator', ...said }))
    expect(insert).toHaveBeenCalledTimes(1)
  })
})
