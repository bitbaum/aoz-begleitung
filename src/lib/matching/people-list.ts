/** The people to pick from in the room search: a page of them, and how many there are. */
import { and, asc, desc, eq, inArray, type SQL } from 'drizzle-orm'
import { db, housingUnit, placement, resident } from '@/lib/db'
import { LANGUAGE_LABELS, getLabel } from '@/lib/constants'
import { residentSearchFields, searchText } from '@/lib/search/text-search'

const COLUMNS = {
  id: resident.id,
  code: resident.code,
  displayName: resident.displayName,
  ageRange: resident.ageRange,
  languages: resident.languages,
}

export interface PersonToPlace {
  id: string
  code: string
  displayName: string | null
  ageRange: string | null
  languages: string[] | null
  /** The home they live in now. */
  homeCode?: string
}

export interface PeoplePage {
  people: PersonToPlace[]
  /** How many the search found; without a search, how many there are. */
  found: number
}

export async function listPeopleToPlace(
  where: SQL | undefined,
  q: string,
  limit: number,
): Promise<PeoplePage> {
  const everyone = db
    .select(COLUMNS)
    .from(resident)
    .where(where)
    .orderBy(desc(resident.createdAt), asc(resident.id))
  if (!q) {
    const [people, found] = await Promise.all([everyone.limit(limit), db.$count(resident, where)])
    return { people, found }
  }
  const hits = searchText(await everyone, q, [
    ...residentSearchFields((person: PersonToPlace) => person),
    {
      name: 'languages',
      get: (person: PersonToPlace) =>
        (person.languages ?? []).map((code) => getLabel(LANGUAGE_LABELS, code)),
    },
  ])
  return { people: hits.slice(0, limit), found: hits.length }
}

/** The same people, each with the home they live in. */
export async function withHomes(people: PersonToPlace[]): Promise<PersonToPlace[]> {
  if (people.length === 0) return people
  const ids = people.map(({ id }) => id)
  const homes = await db
    .select({ id: placement.residentId, homeCode: housingUnit.code })
    .from(placement)
    .innerJoin(housingUnit, eq(housingUnit.id, placement.housingUnitId))
    .where(and(inArray(placement.residentId, ids), eq(placement.status, 'ACTIVE')))
  const codeOf = new Map(homes.map((home) => [home.id, home.homeCode]))
  return people.map((person) => ({ ...person, homeCode: codeOf.get(person.id) }))
}
