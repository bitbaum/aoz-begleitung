import { PgDialect } from 'drizzle-orm/pg-core'
import { findMessageResident, staffInbox } from '../queries'

const queries = vi.hoisted(() => ({ resident: vi.fn(), threads: vi.fn() }))
vi.mock('@/lib/db', async () => {
  const schema = await import('@/lib/db/schema')
  const { QueryBuilder } = await import('drizzle-orm/pg-core')
  const builder = new QueryBuilder()
  return {
    ...schema,
    db: {
      select: builder.select.bind(builder),
      query: {
        resident: { findFirst: queries.resident },
        messageThread: { findMany: queries.threads },
      },
    },
  }
})
const colleague = {
  id: 'staff-1',
  role: 'BETREUUNG' as const,
  scope: 'OWN_DOMAIN' as const,
  isSystemAdmin: false,
}
const restricted = {
  ...colleague,
  siteAccess: 'ASSIGNED_UNITS' as const,
  assignedUnitIds: ['house-1'],
}
beforeEach(() => {
  vi.clearAllMocks()
  queries.resident.mockResolvedValue(undefined)
  queries.threads.mockResolvedValue([])
})

it('scopes a direct conversation to active placements in the staff units', async () => {
  await findMessageResident('resident-1', 'TEAM', restricted)
  const query = new PgDialect().sqlToQuery(queries.resident.mock.calls[0][0].where)
  expect(query.params).toContain('resident-1')
  expect(query.params).toContain('ACTIVE')
  expect(query.params).toContain('house-1')
  expect(query.sql).toContain('Placement')
})
it('applies the same scope before reading the staff inbox', async () => {
  await staffInbox(restricted)
  const query = new PgDialect().sqlToQuery(queries.threads.mock.calls[0][0].where)
  expect(query.params).toContain('ACTIVE')
  expect(query.params).toContain('house-1')
  expect(query.sql).toContain('Resident')
})
it('retains explicit all-unit access without adding a unit restriction', async () => {
  const viewer = { ...colleague, siteAccess: 'ALL_UNITS' as const, assignedUnitIds: [] }
  await findMessageResident('resident-1', 'TEAM', viewer)
  // No unit restriction — only the world (real, for a real viewer).
  expect(new PgDialect().sqlToQuery(queries.resident.mock.calls[0][0].where).params).toEqual([
    'resident-1',
    false,
  ])
  await staffInbox(viewer)
  const inbox = new PgDialect().sqlToQuery(queries.threads.mock.calls[0][0].where)
  expect(inbox.sql).not.toContain('Placement')
  expect(inbox.params).toEqual(['TEAM', false])
})
it('keeps a /demo persona to simulated clients, in the thread and the inbox', async () => {
  const persona = {
    ...colleague,
    siteAccess: 'ALL_UNITS' as const,
    assignedUnitIds: [],
    isSimulated: true,
  }
  await findMessageResident('resident-1', 'TEAM', persona)
  const direct = new PgDialect().sqlToQuery(queries.resident.mock.calls[0][0].where)
  expect(direct.sql).toContain('"isSimulated"')
  expect(direct.params).toEqual(['resident-1', true])
  await staffInbox(persona)
  expect(new PgDialect().sqlToQuery(queries.threads.mock.calls[0][0].where).params).toEqual([
    'TEAM',
    true,
  ])
})
it('gives a job coach only their own conversation, with their own clients', async () => {
  const coach = {
    ...colleague,
    role: 'JOBCOACH' as const,
    siteAccess: 'ALL_UNITS' as const,
    assignedUnitIds: [],
  }
  await findMessageResident('resident-1', 'TEAM', coach)
  expect(queries.resident).not.toHaveBeenCalled()

  await findMessageResident('resident-1', 'JOB', coach)
  const direct = new PgDialect().sqlToQuery(queries.resident.mock.calls[0][0].where)
  expect(direct.sql).toContain('CareAssignment')
  expect(direct.params).toContain('staff-1')

  await staffInbox(coach)
  const inbox = new PgDialect().sqlToQuery(queries.threads.mock.calls[0][0].where)
  expect(inbox.params).toContain('JOB')
  expect(inbox.params).not.toContain('TEAM')
})
