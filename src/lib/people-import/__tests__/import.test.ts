/** A list against a real (in-memory) database: what is new, what is filled, what is left alone. */
import type { PGlite } from '@electric-sql/pglite'
import {
  openSharedDb,
  seedAndImport,
  SHARED_DB_SETUP_TIMEOUT_MS,
} from '@/lib/auth/__tests__/helpers/shared-db'
import { readPeople, tableOfText } from '../read'

const holder = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: new Proxy({}, { get: (_, prop) => Reflect.get(holder.db as object, prop) }),
}))

const admin = { id: 'staff-dual', isSimulated: false } as never
let pg: PGlite
beforeAll(async () => {
  pg = await openSharedDb(holder)
  await seedAndImport(pg)
  await pg.exec(`
    UPDATE "User" SET name = 'Anna Beispiel', role = 'JOBCOACH' WHERE id = 'staff-dual';
    INSERT INTO "Resident" (id, "updatedAt", code, "displayName", languages, status) VALUES
      ('known', now(), 'K-1', 'Lea', '{AR}', 'ACTIVE'), ('namesake', now(), 'K-2', 'Bo Muster', NULL, 'ACTIVE');`)
}, SHARED_DB_SETUP_TIMEOUT_MS)
afterAll(async () => pg?.close())

const LIST = `Code;Name;Sprachen;Geschlecht;E-Mail;Jobcoach
K-1;Lea Anders;Englisch;w;;Anna Beispiel
;Bo Muster;;;;
;Cem Neu;Türkisch;m;cem@example.test;Wer Auchimmer
;Cem Doppelt;;;cem@example.test;
;;Deutsch;;;`

it('opens, fills and leaves alone, and a second run changes nothing', async () => {
  const { planPeople } = await import('../plan')
  const { savePeople } = await import('../save')
  const { people } = readPeople(tableOfText(LIST))
  const plan = await planPeople(admin, people)
  expect(plan.map(({ kind }) => kind)).toEqual(['fill', 'sameName', 'new', 'skip', 'skip'])
  // What stands in the file stays: only the empty field and the free seat are filled.
  expect(plan[0].values).toEqual({ gender: 'FEMALE' })
  expect(plan[0].seats).toEqual([{ role: 'JOB', staffId: 'staff-dual' }])
  expect(plan[2].notes.join()).toContain('Wer Auchimmer')

  const saved = await savePeople(admin, plan, { sameNameToo: false })
  expect(saved).toMatchObject({ created: 1, filled: 1 })
  const { rows } = await pg.query(
    `SELECT "displayName", languages, gender, "privacyNeed" FROM "Resident" WHERE "displayName" IN ('Lea', 'Cem Neu') ORDER BY 1`,
  )
  expect(rows).toEqual([
    { displayName: 'Cem Neu', languages: ['TR'], gender: 'MALE', privacyNeed: null },
    { displayName: 'Lea', languages: ['AR'], gender: 'FEMALE', privacyNeed: null },
  ])
  const again = await planPeople(admin, people)
  expect(again.map(({ kind }) => kind)).toEqual(['known', 'sameName', 'known', 'skip', 'skip'])
})
