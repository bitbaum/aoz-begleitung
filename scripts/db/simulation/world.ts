/**
 * The PLAN of the simulated world: buildings, flats, rooms and people, as plain
 * data. Pure and deterministic (same seed → same plan), so it is tested without
 * a database and the writer (`./core.ts`) only has to persist it.
 *
 * Everything here is INVENTED. Street names are generic Zurich-sounding names
 * with made-up house numbers; people's names are plausible combinations for
 * the origin mix AOZ actually serves, matched to nobody. Nothing is a
 * statement about a real person, and every row the writer makes carries
 * `isSimulated = true`.
 */
import { BRAND } from '@/lib/config/brand'
import { DEMO_PERSONAS, personaCode } from '@/lib/simulation/personas'
import { simId, type Rng } from './context'

export interface PlannedBuilding {
  /** Part of every id under it; never shown. */
  key: string
  /** What the team calls it; its flats are «Birkenweg Whg. 1», «Whg. 2», … */
  name: string
  street: string
  postcode: string
  units: number
}

/** Five invented buildings in Zurich — 30 flats. */
export const SIMULATED_BUILDINGS: readonly PlannedBuilding[] = [
  { key: 'SIM-ZH-A', name: 'Birkenweg', street: 'Birkenweg 117', postcode: '8050', units: 7 },
  {
    key: 'SIM-ZH-B',
    name: 'Lindenhofstrasse',
    street: 'Lindenhofstrasse 242',
    postcode: '8048',
    units: 6,
  },
  { key: 'SIM-ZH-C', name: 'Ahornweg', street: 'Ahornweg 308', postcode: '8052', units: 6 },
  {
    key: 'SIM-ZH-D',
    name: 'Kastanienstrasse',
    street: 'Kastanienstrasse 423',
    postcode: '8004',
    units: 6,
  },
  { key: 'SIM-ZH-E', name: 'Eschenweg', street: 'Eschenweg 505', postcode: '8046', units: 5 },
] as const

export interface Origin {
  country: string
  languages: readonly string[]
  male: readonly string[]
  female: readonly string[]
  family: readonly string[]
  /** Rough share of the caseload. */
  weight: number
}

/** The origin mix, with invented given/family name pools per origin. */
export const ORIGINS: readonly Origin[] = [
  {
    country: 'Eritrea',
    languages: ['ti'],
    male: ['Yonas', 'Filmon', 'Mehari', 'Robel', 'Biniam', 'Awet', 'Natnael'],
    female: ['Senait', 'Rahel', 'Abeba', 'Helen', 'Luwam', 'Saba', 'Ruta'],
    family: ['Tekle', 'Habte', 'Berhane', 'Kidane', 'Ghebremedhin', 'Woldu', 'Asmerom'],
    weight: 20,
  },
  {
    country: 'Afghanistan',
    languages: ['fa', 'ps'],
    male: ['Ahmad', 'Farid', 'Jawad', 'Hamid', 'Sohail', 'Naveed', 'Mustafa'],
    female: ['Mursal', 'Zahra', 'Parwana', 'Shabnam', 'Freshta', 'Nilab', 'Marzia'],
    family: ['Rahimi', 'Sultani', 'Noori', 'Hakimi', 'Ahmadzai', 'Safi', 'Karimzada'],
    weight: 22,
  },
  {
    country: 'Syrien',
    languages: ['ar', 'ku'],
    male: ['Omar', 'Khaled', 'Rami', 'Bassel', 'Tarek', 'Majd'],
    female: ['Lina', 'Rana', 'Hiba', 'Nour-Alhuda', 'Dima', 'Reem'],
    family: ['Haddad', 'Khalil', 'Darwish', 'Sabbagh', 'Hamdan', 'Issa'],
    weight: 14,
  },
  {
    country: 'Ukraine',
    languages: ['uk', 'ru'],
    male: ['Oleksandr', 'Dmytro', 'Andrii', 'Serhii', 'Taras', 'Bohdan'],
    female: ['Olena', 'Iryna', 'Kateryna', 'Oksana', 'Yuliia', 'Halyna'],
    family: ['Kovalenko', 'Shevchuk', 'Bondarenko', 'Melnyk', 'Tkachenko', 'Kravets'],
    weight: 16,
  },
  {
    country: 'Türkei',
    languages: ['tr', 'ku'],
    male: ['Emre', 'Murat', 'Baran', 'Serkan', 'Deniz', 'Cem'],
    female: ['Elif', 'Zeynep', 'Derya', 'Ayse', 'Sevda', 'Gülay'],
    family: ['Yildiz', 'Demir', 'Aydin', 'Kaya', 'Özdemir', 'Arslan'],
    weight: 12,
  },
  {
    country: 'Iran',
    languages: ['fa'],
    male: ['Reza', 'Arash', 'Babak', 'Kian', 'Omid'],
    female: ['Niloufar', 'Shirin', 'Mahsa', 'Leila', 'Ladan'],
    family: ['Karimi', 'Hosseini', 'Moradi', 'Jafari', 'Rostami'],
    weight: 8,
  },
  {
    country: 'Somalia',
    languages: ['so', 'ar'],
    male: ['Abdirahman', 'Mahad', 'Liban', 'Abdullahi', 'Hassan'],
    female: ['Hodan', 'Ayaan', 'Fadumo', 'Hibo', 'Sahra'],
    family: ['Warsame', 'Abdi', 'Farah', 'Osman', 'Jama'],
    weight: 8,
  },
  {
    country: 'Sri Lanka',
    languages: ['ta'],
    male: ['Tharshan', 'Kajan', 'Niroshan', 'Sutharsan'],
    female: ['Nirosha', 'Priya', 'Thanusha', 'Kavitha'],
    family: ['Sivakumar', 'Rajendran', 'Thevarajah', 'Kanagaratnam'],
    weight: 6,
  },
  {
    country: 'Irak',
    languages: ['ar', 'ku'],
    male: ['Ali', 'Haider', 'Karwan', 'Saman'],
    female: ['Shilan', 'Zainab', 'Avin', 'Noor'],
    family: ['Al-Jabouri', 'Barzani', 'Hassan', 'Kareem'],
    weight: 4,
  },
  {
    country: 'Äthiopien',
    languages: ['am', 'om'],
    male: ['Dawit', 'Tesfaye', 'Mulugeta', 'Bereket'],
    female: ['Meron', 'Tigist', 'Hanna', 'Selamawit'],
    family: ['Alemu', 'Bekele', 'Girma', 'Tadesse'],
    weight: 4,
  },
] as const

export interface PlannedSpot {
  id: string
  code: string
  label: string
  type: 'ROOM' | 'PRIVATE_ROOM' | 'BED'
  parentId: string | null
  /** Beds a person can be placed on: a PRIVATE_ROOM, or a BED in a shared ROOM. */
  placeable: boolean
}

export interface PlannedUnit {
  id: string
  /** Part of every id under it; never shown. */
  key: string
  code: string
  buildingKey: string
  buildingCode: string
  address: string
  floor: number
  rooms: number
  beds: number
  spots: PlannedSpot[]
  groundFloor: boolean
  elevator: boolean
}

export type Gender = 'MALE' | 'FEMALE'

export interface PlannedResident {
  id: string
  code: string
  displayName: string
  country: string
  gender: Gender
  languages: string[]
  ageRange: 'YOUNG_ADULT' | 'ADULT' | 'MIDDLE_AGED' | 'SENIOR'
  familyStatus: 'SINGLE' | 'COUPLE' | 'FAMILY_WITH_CHILDREN' | 'SINGLE_PARENT'
  sleepSchedule: 'EARLY_BIRD' | 'STANDARD' | 'NIGHT_OWL' | 'IRREGULAR'
  socialStyle: 'INTROVERTED' | 'MODERATE' | 'EXTROVERTED'
  smokingStatus: 'NON_SMOKER' | 'OUTDOOR_SMOKER'
  supportLevel: 'STANDARD' | 'ELEVATED' | 'INTENSIVE'
  noiseTolerance: number
  cleanlinessPractice: number
  privacyNeed: number
  /** Persona key when this row is the demo's client persona. */
  persona: string | null
}

export interface PlannedPlacement {
  id: string
  residentId: string
  unitId: string
  spotId: string
  daysAgo: number
}

export interface WorldPlan {
  units: PlannedUnit[]
  residents: PlannedResident[]
  placements: PlannedPlacement[]
}

export const SIMULATED_RESIDENT_COUNT = 120

export function simulatedResidentCode(index: number): string {
  return `${BRAND.residentCodePrefix}SIM${String(index).padStart(4, '0')}`
}

/** The stable id key of a flat. Its code may be reworded; this may not. */
export function simulatedUnitKey(building: PlannedBuilding, index: number): string {
  return `${building.key}${String(index).padStart(2, '0')}`
}

function planUnit(rng: Rng, building: PlannedBuilding, index: number): PlannedUnit {
  const key = simulatedUnitKey(building, index)
  const id = simId('unit', key)
  const floor = Math.floor((index - 1) / 2)
  const rooms = rng.int(2, 5)
  const spots: PlannedSpot[] = []
  for (let room = 1; room <= rooms; room++) {
    const roomId = simId('spot', key, `R${room}`)
    // About one room in four is shared by two people.
    const shared = rng.chance(0.25)
    spots.push({
      id: roomId,
      code: `R${room}`,
      label: `Zimmer ${room}`,
      // A single room IS the place; only a shared room contains beds.
      type: shared ? 'ROOM' : 'PRIVATE_ROOM',
      parentId: null,
      placeable: !shared,
    })
    if (shared) {
      for (const bed of ['A', 'B']) {
        spots.push({
          id: simId('spot', key, `R${room}`, `B${bed}`),
          code: `R${room}-B${bed}`,
          label: `Bett ${bed}`,
          type: 'BED',
          parentId: roomId,
          placeable: true,
        })
      }
    }
  }
  const side = index % 2 === 1 ? 'links' : 'rechts'
  return {
    id,
    key,
    code: `${building.name} Whg. ${index}`,
    buildingKey: building.key,
    buildingCode: building.street,
    address: `${building.street}, ${building.postcode} Zürich (${floor === 0 ? 'EG' : `${floor}. OG`} ${side})`,
    floor,
    rooms,
    beds: spots.filter((spot) => spot.placeable).length,
    spots,
    groundFloor: floor === 0,
    elevator: building.units > 6,
  }
}

function scale(rng: Rng): number {
  return rng.weighted([
    [2, 1],
    [3, 3],
    [4, 2],
    [5, 1],
  ] as const)
}

function planResident(rng: Rng, index: number): PlannedResident {
  const origin = rng.weighted(ORIGINS.map((o) => [o, o.weight] as const))
  const gender: Gender = rng.chance(0.6) ? 'MALE' : 'FEMALE'
  const given = rng.pick(gender === 'MALE' ? origin.male : origin.female)
  const languages = [...origin.languages]
  if (rng.chance(0.35)) languages.push('de')
  if (rng.chance(0.4)) languages.push('en')
  if (origin.country === 'Somalia' && rng.chance(0.3)) languages.push('it')
  return {
    id: simId('res', String(index).padStart(4, '0')),
    code: simulatedResidentCode(index),
    displayName: `${given} ${rng.pick(origin.family)}`,
    country: origin.country,
    gender,
    languages,
    ageRange: rng.weighted([
      ['YOUNG_ADULT', 4],
      ['ADULT', 5],
      ['MIDDLE_AGED', 2],
      ['SENIOR', 1],
    ] as const),
    familyStatus: rng.weighted([
      ['SINGLE', 8],
      ['COUPLE', 1],
      ['SINGLE_PARENT', 1],
    ] as const),
    sleepSchedule: rng.weighted([
      ['EARLY_BIRD', 2],
      ['STANDARD', 5],
      ['NIGHT_OWL', 2],
      ['IRREGULAR', 1],
    ] as const),
    socialStyle: rng.pick(['INTROVERTED', 'MODERATE', 'EXTROVERTED'] as const),
    smokingStatus: rng.chance(0.2) ? 'OUTDOOR_SMOKER' : 'NON_SMOKER',
    supportLevel: rng.weighted([
      ['STANDARD', 7],
      ['ELEVATED', 2],
      ['INTENSIVE', 1],
    ] as const),
    noiseTolerance: scale(rng),
    cleanlinessPractice: scale(rng),
    privacyNeed: scale(rng),
    persona: null,
  }
}

/**
 * The whole plan. Resident #1 is the demo's client persona, so signing in as
 * «Klient*in» lands in a flat with flatmates, chores and a house event.
 */
export function planWorld(rng: Rng, residentCount = SIMULATED_RESIDENT_COUNT): WorldPlan {
  const units = SIMULATED_BUILDINGS.flatMap((building) =>
    Array.from({ length: building.units }, (_, i) => planUnit(rng, building, i + 1)),
  )
  const residents = Array.from({ length: residentCount }, (_, i) => planResident(rng, i + 1))

  const client = DEMO_PERSONAS.find((persona) => persona.side === 'resident')
  if (client && residents[0]) {
    residents[0] = {
      ...residents[0],
      id: simId('res', client.key),
      code: personaCode(client),
      displayName: client.name,
      country: 'Eritrea',
      gender: 'FEMALE',
      languages: ['ti', 'en', 'de'],
      persona: client.key,
    }
  }

  // Fill flats in order, leaving a free bed in about every third flat (a full
  // world cannot show anybody being placed) and ~6% of people unplaced.
  const toPlace = residents.slice(0, Math.round(residents.length * 0.94))
  const placements: PlannedPlacement[] = []
  let next = 0
  units.forEach((unit, unitIndex) => {
    const beds = unit.spots.filter((spot) => spot.placeable)
    const keepFree = unitIndex % 3 === 2 ? 1 : 0
    for (const bed of beds.slice(0, Math.max(0, beds.length - keepFree))) {
      const person = toPlace[next++]
      if (!person) return
      placements.push({
        id: simId('plc', person.id.replace(/^sim-res-/, '')),
        residentId: person.id,
        unitId: unit.id,
        spotId: bed.id,
        daysAgo: rng.int(20, 700),
      })
    }
  })
  return { units, residents, placements }
}
