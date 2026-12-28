import { findMessageResident, staffInbox } from '../queries'

/** Every statement as it would reach the database, which answers nothing. */
const sent = vi.hoisted(() => [] as { sql: string; params: unknown[] }[])
vi.mock('@/lib/db', async () => {
  const { drizzle } = await import('drizzle-orm/pg-proxy')
  const schema = await import('@/lib/db/schema')
  const relations = await import('@/lib/db/relations')
  return {
    ...schema,
    db: drizzle(
      async (sql, params) => {
        sent.push({ sql, params })
        return { rows: [] }
      },
      { schema: { ...schema, ...relations } },
    ),
  }
})
/** The last one, without its row limits. */
const last = () => {
  const { sql, params } = sent.at(-1)!
  return { sql, params: params.filter((value) => typeof value !== 'number') }
}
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
  sent.length = 0
})

it('scopes a direct conversation to active placements in the staff units', async () => {
  await findMessageResident('resident-1', 'TEAM', restricted)
  const query = last()
  expect(query.params).toContain('resident-1')
  expect(query.params).toContain('ACTIVE')
  expect(query.params).toContain('house-1')
  expect(query.sql).toContain('Placement')
})
it('applies the same scope before reading the staff inbox', async () => {
  await staffInbox(restricted)
  const query = last()
  expect(query.params).toContain('ACTIVE')
  expect(query.params).toContain('house-1')
  expect(query.sql).toContain('Resident')
})
it('retains explicit all-unit access without adding a unit restriction', async () => {
  const viewer = { ...colleague, siteAccess: 'ALL_UNITS' as const, assignedUnitIds: [] }
  await findMessageResident('resident-1', 'TEAM', viewer)
  // No unit restriction — only the world (real, for a real viewer).
  expect(last().params).toEqual(['resident-1', false])
  await staffInbox(viewer)
  const inbox = last()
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
  const direct = last()
  expect(direct.sql).toContain('"isSimulated"')
  expect(direct.params).toEqual(['resident-1', true])
  await staffInbox(persona)
  expect(last().params).toEqual(['TEAM', true])
})
it('gives a job coach only their own conversation, with their own clients', async () => {
  const coach = {
    ...colleague,
    role: 'JOBCOACH' as const,
    siteAccess: 'ALL_UNITS' as const,
    assignedUnitIds: [],
  }
  await findMessageResident('resident-1', 'TEAM', coach)
  expect(sent).toEqual([])

  await findMessageResident('resident-1', 'JOB', coach)
  const direct = last()
  expect(direct.sql).toContain('CareAssignment')
  expect(direct.params).toContain('staff-1')

  await staffInbox(coach)
  const inbox = last()
  expect(inbox.params).toContain('JOB')
  expect(inbox.params).not.toContain('TEAM')
})
