/** The people without a room who suit one home best. */
import type { Resident } from '@/lib/db'
import { getUnitFitConcerns } from '@/lib/compatibility'
import { calculateApartmentFit, calculateApartmentProfile } from '@/lib/compatibility/aggregate'
import { toResidentProfile } from '@/lib/compatibility/convert'
import type { WorldViewer } from '@/lib/simulation/world'
import { bestOf, peopleInStretches, withoutRoom } from './candidates'
import type { UnitMatch } from './types'

export function findPeopleFor(
  viewer: WorldViewer,
  unit: Parameters<typeof getUnitFitConcerns>[1] & {
    id: string
    placements: { resident: Resident }[]
  },
  suits: (match: UnitMatch) => boolean,
  limit: number,
): Promise<UnitMatch[]> {
  const home = calculateApartmentProfile(
    unit.placements.map((one) => toResidentProfile(one.resident)),
  )
  home.unitId = unit.id
  return bestOf(
    peopleInStretches(withoutRoom(viewer)),
    (people) =>
      people
        .map((resident) => {
          const apartmentFit = calculateApartmentFit(toResidentProfile(resident), home)
          return {
            resident,
            fitScore: apartmentFit.fitScore,
            apartmentFit,
            concerns: getUnitFitConcerns(resident, unit).concerns,
          }
        })
        .filter(suits),
    (a, b) => b.fitScore - a.fitScore,
    limit,
  )
}
