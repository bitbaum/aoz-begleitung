import { and, asc, eq, inArray, ne, type SQL } from 'drizzle-orm'
import { db, housingUnit, placementSpot, resident } from '@/lib/db'
import { residentScopeFilter, unitScopeFilter, type SiteCapabilities } from '@/lib/auth/site-access'
import { IN_CARE_RESIDENT_STATUSES } from '@/lib/config/resident-status'
import { residentSearchFields, searchText } from '@/lib/search/text-search'
import {
  residentWorldFilter,
  unitIdInWorld,
  unitWorldFilter,
  type WorldViewer,
} from '@/lib/simulation/world'
import { residentOptionLabel } from '@/lib/utils/resident-name'
import { unitLabel } from '@/lib/utils/unit-name'
import {
  CHOICE_LIMIT,
  FOUND_LIMIT,
  type HOME_CHOICES,
  type Choice,
  type Choices,
  type ChoiceSet,
  type SpotSet,
} from './types'

type Viewer = WorldViewer & SiteCapabilities

const PERSON = {
  id: resident.id,
  code: resident.code,
  displayName: resident.displayName,
  isPlaceholder: resident.isPlaceholder,
}
const HOME = {
  id: housingUnit.id,
  code: housingUnit.code,
  nickname: housingUnit.nickname,
  address: housingUnit.address,
}

type Person = { id: string; code: string; displayName: string | null; isPlaceholder: boolean }
type Home = { id: string; code: string; nickname: string | null; address: string }

const personChoice = (person: Person): Choice => ({
  id: person.id,
  label: residentOptionLabel(person),
})
const homeChoice = (home: Home): Choice => ({
  id: home.id,
  label: `${unitLabel(home)} · ${home.address}`,
})

/** Who or what may be chosen: this viewer's world and sites, then the set. */
function peopleWhere(viewer: Viewer, set: ChoiceSet): SQL | undefined {
  return and(
    residentWorldFilter(viewer),
    residentScopeFilter(viewer) ?? undefined,
    set === 'people:in-care'
      ? inArray(resident.status, [...IN_CARE_RESIDENT_STATUSES])
      : ne(resident.status, 'EXITED'),
  )
}

const HOME_SET: Record<(typeof HOME_CHOICES)[number], () => SQL | undefined> = {
  'homes:open': () => ne(housingUnit.status, 'CLOSED'),
  'homes:lived-in': () => inArray(housingUnit.status, ['AVAILABLE', 'FULL']),
  // Somebody can move in today: an open home with a free bed.
  'homes:free': () =>
    and(
      ne(housingUnit.status, 'CLOSED'),
      inArray(
        housingUnit.id,
        db
          .select({ id: placementSpot.housingUnitId })
          .from(placementSpot)
          .where(and(eq(placementSpot.status, 'AVAILABLE'), ne(placementSpot.type, 'ROOM'))),
      ),
    ),
  'homes:all': () => undefined,
}

function homesWhere(viewer: Viewer, set: ChoiceSet): SQL | undefined {
  return and(
    unitWorldFilter(viewer),
    unitScopeFilter(viewer) ?? undefined,
    HOME_SET[set as (typeof HOME_CHOICES)[number]](),
  )
}

const people = (where: SQL | undefined, limit?: number) => {
  const query = db
    .select(PERSON)
    .from(resident)
    .where(where)
    .orderBy(asc(resident.displayName), asc(resident.code))
  return limit === undefined ? query : query.limit(limit)
}
const homes = (where: SQL | undefined, limit?: number) => {
  const query = db.select(HOME).from(housingUnit).where(where).orderBy(asc(housingUnit.code))
  return limit === undefined ? query : query.limit(limit)
}

/** The choices of a field, with what is already chosen always among them. */
export async function loadChoices(
  viewer: Viewer,
  set: ChoiceSet,
  chosen?: string | null,
): Promise<Choices> {
  const isPeople = set.startsWith('people:')
  const all = isPeople
    ? (await people(peopleWhere(viewer, set), CHOICE_LIMIT + 1)).map(personChoice)
    : (await homes(homesWhere(viewer, set), CHOICE_LIMIT + 1)).map(homeChoice)
  if (all.length <= CHOICE_LIMIT) return { set, options: all, searched: false }
  if (!chosen) return { set, options: [], searched: true }
  const options = isPeople
    ? (await people(and(peopleWhere(viewer, set), eq(resident.id, chosen)))).map(personChoice)
    : (await homes(and(homesWhere(viewer, set), eq(housingUnit.id, chosen)))).map(homeChoice)
  return { set, options, searched: true }
}

/** What the typed text finds, best match first. */
export async function findChoices(viewer: Viewer, set: ChoiceSet, q: string): Promise<Choice[]> {
  if (!q.trim()) return []
  if (set.startsWith('people:')) {
    const all = await people(peopleWhere(viewer, set))
    return searchText(
      all,
      q,
      residentSearchFields((person: Person) => person),
    )
      .slice(0, FOUND_LIMIT)
      .map(personChoice)
  }
  const all = await homes(homesWhere(viewer, set))
  return searchText(all, q, [
    { name: 'code', get: (home: Home) => home.code },
    { name: 'nickname', get: (home: Home) => home.nickname },
    { name: 'address', get: (home: Home) => home.address },
  ])
    .slice(0, FOUND_LIMIT)
    .map(homeChoice)
}

/** The rooms and beds of one home, for a form that asks where in it. */
export async function spotsOf(
  viewer: WorldViewer,
  housingUnitId: string,
  offer: SpotSet,
): Promise<Choice[]> {
  const spots = await db
    .select({ id: placementSpot.id, code: placementSpot.code, label: placementSpot.label })
    .from(placementSpot)
    .where(
      and(
        eq(placementSpot.housingUnitId, housingUnitId),
        unitIdInWorld(viewer, placementSpot.housingUnitId),
        offer === 'rooms-and-beds' ? undefined : ne(placementSpot.type, 'ROOM'),
        offer === 'free' ? eq(placementSpot.status, 'AVAILABLE') : undefined,
      ),
    )
    .orderBy(asc(placementSpot.code))
  return spots.map((spot) => ({
    id: spot.id,
    label: spot.label ? `${spot.code} · ${spot.label}` : spot.code,
  }))
}
