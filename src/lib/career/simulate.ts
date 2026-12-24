/**
 * Invented career profiles for SIMULATED residents — pure, so it is tested
 * without a database. `scripts/db/simulation/career.ts` inserts the rows.
 *
 * Varied on purpose, because the product has to work for all of them: an
 * experienced professional whose degree is not recognised yet, someone with
 * informal work and little schooling, someone starting from nothing written
 * down at all, and the three support levels. Every name, employer and school
 * here is invented. Deterministic: the same residents give the same profiles.
 */

import { BRAND } from '@/lib/config/brand'
import {
  CareerProfileInputSchema,
  type CareerProfile,
  type CareerProfileInput,
} from '@/lib/config/career'

export interface SimulatedResident {
  id: string
  displayName: string
  /** Codes as the resident register stores them ("AR", "DE", …), if known. */
  languages?: string[] | null
}

type Archetype = (resident: SimulatedResident) => Partial<CareerProfileInput>

const ARCHETYPES: Archetype[] = [
  // An engineer whose degree is under recognition; searches alone.
  () => ({
    headline: 'Bauingenieur mit 9 Jahren Erfahrung im Hochbau',
    summary:
      'Ich habe Baustellen geleitet und Pläne geprüft. Ich suche eine Stelle im Bau oder in der Planung und lerne Deutsch.',
    goalTasks: ['OFFICE', 'MANUAL_WORK'],
    goalRoles: ['Bauzeichner', 'Bauleitung (Assistenz)'],
    skills: ['AutoCAD', 'Statik', 'Projektplanung', 'Excel'],
    experience: [
      {
        role: 'Bauleiter',
        organisation: 'Nordbau Konstruktion (erfunden)',
        place: 'Charkiw',
        from: '2016-04',
        to: '2022-02',
        current: false,
        description: 'Leitung von drei Wohnbauprojekten, Koordination der Subunternehmen.',
      },
      {
        role: 'Bauingenieur',
        organisation: 'Stadtplanungsbüro Ost (erfunden)',
        place: 'Charkiw',
        from: '2013-09',
        to: '2016-03',
        current: false,
        description: null,
      },
    ],
    education: [
      {
        what: 'Master Bauingenieurwesen',
        where: 'Technische Universität (erfunden)',
        from: '2007',
        to: '2013',
        completed: true,
        recognisedInCh: 'IN_PROGRESS',
      },
    ],
    drivingLicences: ['B'],
    hoursPerWeek: 42,
    supportLevel: 'ON_MY_OWN',
    cvPlace: 'Zürich',
  }),
  // Kitchen work in a family restaurant, no certificate; wants a check.
  () => ({
    headline: 'Koch mit Erfahrung in einem Familienrestaurant',
    goalTasks: ['KITCHEN', 'FOOD_SERVICE'],
    goalRoles: ['Koch', 'Küchenhilfe'],
    skills: ['Kochen für viele Gäste', 'Hygiene'],
    experience: [
      {
        role: 'Koch',
        organisation: 'Familienrestaurant (erfunden)',
        place: 'Aleppo',
        from: '2012',
        to: '2019',
        current: false,
        description: 'Zubereitung von Mittag- und Abendessen, Einkauf.',
      },
    ],
    education: [
      {
        what: 'Grundschule',
        where: null,
        from: null,
        to: null,
        completed: true,
        recognisedInCh: null,
      },
    ],
    hoursPerWeek: 30,
    supportLevel: 'WITH_A_CHECK',
  }),
  // Starting from very little: only languages and the wish for help.
  () => ({
    goalTasks: ['CLEANING', 'OUTDOOR'],
    supportLevel: 'WITH_A_COACH',
  }),
  // Care work, informal; asks for a coach.
  () => ({
    headline: `Erfahrung in der ${BRAND.careTeam} älterer Menschen`,
    goalTasks: ['COMPANIONSHIP', 'PERSONAL_CARE'],
    goalRoles: ['Pflegehelferin'],
    skills: ['Geduld im Umgang mit älteren Menschen', 'Kochen'],
    experience: [
      {
        role: `${BRAND.careTeam} der Grossmutter (in der Familie)`,
        organisation: null,
        place: 'Kabul',
        from: '2015',
        to: '2021',
        current: false,
        description: null,
      },
    ],
    supportLevel: 'WITH_A_COACH',
    availableFrom: '2027-01-04',
  }),
  // IT professional, shares nothing with the team (consent off).
  () => ({
    headline: 'Softwareentwickler (Web)',
    summary: 'Fünf Jahre Webentwicklung. Ich suche eine Stelle als Entwickler, gerne Teilzeit.',
    goalTasks: ['IT', 'OFFICE'],
    goalRoles: ['Webentwickler'],
    skills: ['JavaScript', 'SQL', 'Git'],
    experience: [
      {
        role: 'Webentwickler',
        organisation: 'Softwarefirma Morgen (erfunden)',
        place: 'Istanbul',
        from: '2019-01',
        to: null,
        current: true,
        description: 'Online-Shops und interne Werkzeuge.',
      },
    ],
    education: [
      {
        what: 'Bachelor Informatik',
        where: 'Universität (erfunden)',
        from: '2014',
        to: '2018',
        completed: true,
        recognisedInCh: 'NO',
      },
    ],
    supportLevel: 'ON_MY_OWN',
    shareWithCoaches: false,
    cvIncludePhoto: false,
  }),
]

/** Register language codes, as the career profile's lowercase codes, with a level. */
function languagesFor(resident: SimulatedResident, index: number): CareerProfileInput['languages'] {
  const codes = (resident.languages ?? [])
    .map((code) => code.toLowerCase())
    .filter((code) => /^[a-z]{2,3}$/.test(code))
  const rows = codes.map((code, i) => ({
    code,
    level: code === 'de' ? (['A1', 'A2', 'B1'] as const)[index % 3] : i === 0 ? 'NATIVE' : 'B1',
  })) as CareerProfileInput['languages']
  if (!codes.includes('de')) rows.push({ code: 'de', level: index % 2 === 0 ? 'A1' : 'A2' })
  return rows
}

/**
 * One profile per resident, cycling the archetypes. Some residents get none:
 * a register where everybody filled in a career profile would hide the
 * default path (no profile → "with a coach").
 */
export function buildSimulatedCareerProfiles(
  residents: readonly SimulatedResident[],
): (CareerProfile & { residentId: string })[] {
  return residents.flatMap((resident, index) => {
    if (index % 6 === 5) return []
    const archetype = ARCHETYPES[index % ARCHETYPES.length]
    const profile = CareerProfileInputSchema.parse({
      ...archetype(resident),
      languages: languagesFor(resident, index),
      cvName: resident.displayName,
    })
    return [{ ...profile, residentId: resident.id }]
  })
}
