/**
 * People and places, matched in a real (in-memory) database: the SQL form of
 * the rule agrees with `fitOf`, consent holds, and nobody is told twice.
 */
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
const mailed = vi.hoisted(() => [] as string[])
vi.mock('@/lib/notices/client', () => ({
  mailWhatWaits: async (id: string) => void mailed.push(id),
}))

const coach = {
  id: 'staff-dual',
  role: 'JOBCOACH',
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
  siteAccess: 'ALL_UNITS',
  assignedUnitIds: [],
  isSimulated: false,
} as never

let pg: PGlite
beforeAll(async () => {
  pg = await openSharedDb(holder)
  await seedAndImport(pg)
  const person = (id: string, name: string, status = 'ACTIVE') =>
    `INSERT INTO "Resident" (id, "updatedAt", code, "displayName", "ageRange", gender, status)
     VALUES ('${id}', now(), '${id}', '${name}', 'ADULT', 'FEMALE', '${status}');`
  const wants = (id: string, tasks: string[], roles: string[], german: string, share = true) =>
    `INSERT INTO "CareerProfile" ("residentId", "updatedAt", "goalTasks", "goalRoles", languages, "shareWithCoaches")
     VALUES ('${id}', now(), '${JSON.stringify(tasks)}', '${JSON.stringify(roles)}',
       '[{"code":"de","level":"${german}"}]', ${share});`
  await pg.exec(
    [
      person('kitchen', 'Zora'),
      wants('kitchen', ['KITCHEN'], [], 'B1'),
      person('role', 'Adam'),
      wants('role', [], ['Küchenhilfe'], 'A2'),
      person('low', 'Bea'),
      wants('low', ['CLEANING'], [], 'A1'),
      person('private', 'Cem'),
      wants('private', ['KITCHEN'], [], 'B1', false),
      person('other', 'Dana'),
      wants('other', ['IT'], ['Bar'], 'C1'),
      person('left', 'Eli', 'EXITED'),
      wants('left', ['KITCHEN'], [], 'B1'),
      `INSERT INTO "CareAssignment" (id, "updatedAt", "residentId", "staffId", role)
       VALUES ('seat', now(), 'kitchen', 'staff-dual', 'JOB');`,
      `INSERT INTO "Opportunity" (id, "updatedAt", kind, title, description, organisation, status, "germanLevel", "taskMix", "permitRequirement")
       VALUES ('place', now(), 'EMPLOYMENT', 'Küchenhilfe im Barbereich', 'x', 'Muster AG', 'PUBLISHED', 'A2',
         '{"KITCHEN":"MAIN","CLEANING":"ALSO","IT":"NOT_INCLUDED"}', 'EMPLOYER_NOTIFIES');`,
    ].join('\n'),
  )
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())

const place = {
  id: 'place',
  title: 'Küchenhilfe im Barbereich',
  taskMix: { KITCHEN: 'MAIN', CLEANING: 'ALSO', IT: 'NOT_INCLUDED' },
  germanLevel: 'A2',
  hoursPerWeek: null,
}

it('lists whose wishes a place meets, own clients first, and only who shares them', async () => {
  const { peopleForPlace, ownPeoplePerPlace } = await import('../matching')
  const { people, total } = await peopleForPlace(coach, place, 10)
  expect(people.map(({ person }) => person.id)).toEqual(['kitchen', 'role', 'low'])
  expect(total).toBe(3)
  expect(people.find(({ person }) => person.id === 'low')?.fit.germanMissing).toEqual({
    needs: 'A2',
    has: 'A1',
  })
  expect((await ownPeoplePerPlace(coach, [place])).get('place')).toBe(1)
})

it('finds a person by name among everybody who looks for work', async () => {
  const { peopleLooking } = await import('../matching')
  expect((await peopleLooking(coach, '', 10)).people.map(({ person }) => person.id)).toEqual([
    'kitchen',
    'role',
    'low',
    'other',
  ])
  expect((await peopleLooking(coach, 'ADA', 10)).total).toBe(1)
})

it('tells the people it suits, once, and not who would need more German', async () => {
  const { tellWhomItSuits } = await import('../matching')
  expect(await tellWhomItSuits('place')).toBe(3)
  expect([...mailed].sort()).toEqual(['kitchen', 'private', 'role'])
  expect(await tellWhomItSuits('place')).toBe(0)
  expect(mailed).toHaveLength(3)
})
