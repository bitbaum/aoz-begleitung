/** «Ja, aufnehmen» in a real (in-memory) database. */
import type { PGlite } from '@electric-sql/pglite'
import {
  openSharedDb,
  seedAndImport,
  SHARED_DB_SETUP_TIMEOUT_MS,
} from '@/lib/auth/__tests__/helpers/shared-db'

const holder = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: new Proxy({}, { get: (_, prop) => Reflect.get(holder.db as object, prop) }),
}))
const mocks = vi.hoisted(() => ({ staff: {} as Record<string, unknown>, told: [] as string[] }))
vi.mock('@/lib/auth', () => ({ requirePermission: async () => mocks.staff }))
vi.mock('@/lib/audit', () => ({ logAudit: async () => undefined }))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('next/server', () => ({ after: (work: () => unknown) => void work() }))
vi.mock('@/lib/opportunities/refresh-translations', () => ({
  refreshTranslations: () => undefined,
}))
vi.mock('@/lib/notices/client', () => ({
  mailWhatWaits: async (id: string) => void mocks.told.push(id),
}))
vi.mock('@/lib/ai/provider', () => ({ hasAIProvider: () => false, completeText: vi.fn() }))

const coach = (isSimulated = false) => ({
  id: 'staff-dual',
  role: 'JOBCOACH',
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
  siteAccess: 'ALL_UNITS',
  assignedUnitIds: [],
  isSimulated,
})
const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(values)) data.set(name, value)
  return data
}

let pg: PGlite
beforeAll(async () => {
  pg = await openSharedDb(holder)
  await seedAndImport(pg)
  await pg.exec(`
    INSERT INTO "Resident" (id, "updatedAt", code, "ageRange", gender, status)
      VALUES ('cook', now(), 'C-1', 'ADULT', 'FEMALE', 'ACTIVE');
    INSERT INTO "CareerProfile" ("residentId", "updatedAt", "goalTasks") VALUES ('cook', now(), '["KITCHEN"]');`)
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())
beforeEach(() => {
  mocks.staff = coach()
})

it('pasted jobs wait for a yes, those people look for come first', async () => {
  const { pasteLeads } = await import('../leads')
  const { leadQueue } = await import('@/lib/leads/queue')
  const text = 'Buchhalterin\nhttps://a.example/1\nKüchenhilfe\nhttps://a.example/2'
  expect((await pasteLeads({}, form({ text }))).error).toBeUndefined()
  await pasteLeads({}, form({ text }))
  const { rows, total, suiting } = await leadQueue(coach() as never, 10)
  expect([total, suiting]).toEqual([2, 1])
  expect(rows[0]).toMatchObject({ title: 'Küchenhilfe', suits: 1 })
  expect((await leadQueue(coach(true) as never, 10)).total).toBe(0)
})

it('one yes publishes it with the stated route, tells whom it suits, and works once', async () => {
  const { takeLead } = await import('../leads')
  const { leadQueue } = await import('@/lib/leads/queue')
  const [{ id }] = (await leadQueue(coach() as never, 10)).rows
  expect((await takeLead({}, form({ id, permit: 'NONE' }))).error).toBeDefined()
  mocks.staff = coach(true)
  expect((await takeLead({}, form({ id, permit: 'EMPLOYER_NOTIFIES' }))).error).toBeDefined()
  mocks.staff = coach()
  expect((await takeLead({}, form({ id, permit: 'EMPLOYER_NOTIFIES' }))).done).toBeDefined()
  expect((await takeLead({}, form({ id, permit: 'EMPLOYER_NOTIFIES' }))).error).toBeDefined()
  const { rows } = await pg.query(
    `SELECT title, status, "permitRequirement", website, "taskMix" FROM "Opportunity"`,
  )
  expect(rows).toEqual([
    {
      title: 'Küchenhilfe',
      status: 'PUBLISHED',
      permitRequirement: 'EMPLOYER_NOTIFIES',
      website: 'https://a.example/2',
      taskMix: { KITCHEN: 'MAIN' },
    },
  ])
  await vi.waitFor(() => expect(mocks.told).toEqual(['cook']))
})

it('«Passt nicht» does not come back', async () => {
  const { skipLead } = await import('../leads')
  const { openLeads } = await import('@/lib/leads/queue')
  const { db, jobLead } = await import('@/lib/db')
  const [left] = await db.query.jobLead.findMany({ where: openLeads(coach()) })
  await skipLead(left.id)
  expect(await db.$count(jobLead, openLeads(coach()))).toBe(0)
})
