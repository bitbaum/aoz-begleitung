import { describe, expect, it } from 'vitest'
import { endedAsMove, isUnfinishedMove, latestPlacement } from '../unfinished-moves'
import { moverKey, offeredMovers, parseMoverKey, parseMovers } from '../transfer'
import { linkRefusal, orderedPair, otherOf, togetherUnits } from '../resident-links'
import { hasOpenMoveOutFor } from '../move'

const d = (day: number) => new Date(`2026-11-${String(day).padStart(2, '0')}T10:00:00Z`)

describe('«Umzug nicht abgeschlossen» — who is stranded mid-move', () => {
  const transferred = {
    status: 'TRANSFERRED' as const,
    endReason: 'REQUEST',
    startDate: d(1),
    endDate: d(10),
  }
  const endedOnRequest = {
    status: 'ENDED' as const,
    endReason: 'REQUEST',
    startDate: d(1),
    endDate: d(10),
  }
  const endedConflict = {
    status: 'ENDED' as const,
    endReason: 'CONFLICT',
    startDate: d(1),
    endDate: d(10),
  }
  const active = { status: 'ACTIVE' as const, endReason: null, startDate: d(11), endDate: null }

  it('is a person whose last placement closed as a move and who has no active one', () => {
    expect(isUnfinishedMove('PLACED', [transferred])).toBe(true)
    expect(isUnfinishedMove('ACTIVE', [endedOnRequest])).toBe(true)
    expect(isUnfinishedMove('TRANSFERRED', [transferred])).toBe(true)
  })

  it('is not someone who lives somewhere now', () => {
    expect(isUnfinishedMove('PLACED', [transferred, active])).toBe(false)
    // Even when the active stay is dated before the closed one (out-of-order data).
    expect(
      isUnfinishedMove('PLACED', [
        { ...active, startDate: d(1) },
        { ...transferred, startDate: d(2) },
      ]),
    ).toBe(false)
  })

  it('is not someone whose last placement ended for another reason', () => {
    expect(isUnfinishedMove('ACTIVE', [endedConflict])).toBe(false)
    expect(endedAsMove(endedConflict)).toBe(false)
    // An older move does not count once a later stay ended otherwise.
    expect(
      isUnfinishedMove('ACTIVE', [
        transferred,
        { ...endedConflict, startDate: d(12), endDate: d(20) },
      ]),
    ).toBe(false)
  })

  it('is not someone who left AOZ, nor someone never placed', () => {
    expect(isUnfinishedMove('EXITED', [transferred])).toBe(false)
    expect(isUnfinishedMove('ACTIVE', [])).toBe(false)
  })

  it('reads the LAST placement: latest start, then latest end', () => {
    const a = { ...endedConflict, startDate: d(1), endDate: d(5) }
    const b = { ...transferred, startDate: d(1), endDate: d(9) }
    expect(latestPlacement([a, b])).toBe(b)
    expect(isUnfinishedMove('ACTIVE', [a, b])).toBe(true)
  })
})

describe('one open move-out inspection per room', () => {
  const room = { housingUnitId: 'u1', spotId: 's1' }
  const row = { kind: 'MOVE_OUT', status: 'TO_SCHEDULE', housingUnitId: 'u1', spotId: 's1' }

  it('finds an open move-out for the same room', () => {
    expect(hasOpenMoveOutFor([row], room)).toBe(true)
    expect(hasOpenMoveOutFor([{ ...row, status: 'SCHEDULED' }], room)).toBe(true)
  })

  it('ignores done/cancelled ones, other rooms, other kinds', () => {
    expect(hasOpenMoveOutFor([{ ...row, status: 'DONE' }], room)).toBe(false)
    expect(hasOpenMoveOutFor([{ ...row, status: 'CANCELLED' }], room)).toBe(false)
    expect(hasOpenMoveOutFor([{ ...row, spotId: 's2' }], room)).toBe(false)
    expect(hasOpenMoveOutFor([{ ...row, spotId: null }], room)).toBe(false)
    expect(hasOpenMoveOutFor([{ ...row, kind: 'PERIODIC_GENERAL' }], room)).toBe(false)
  })

  it('matches a whole-unit move-out to a whole-unit room', () => {
    expect(
      hasOpenMoveOutFor([{ ...row, spotId: null }], { housingUnitId: 'u1', spotId: null }),
    ).toBe(true)
  })
})

describe('movers in the transfer form', () => {
  it('keys a housed mover by placement and an unhoused one by resident', () => {
    expect(moverKey('move', 'p1')).toBe('move:p1')
    expect(parseMoverKey('move:p1')).toEqual({ kind: 'move', id: 'p1' })
    expect(parseMoverKey('place:r1')).toEqual({ kind: 'place', id: 'r1' })
    expect(parseMoverKey('other:r1')).toBeNull()
    expect(parseMoverKey('move:')).toBeNull()
    expect(parseMoverKey('move:a:b')).toBeNull()
  })

  it('reads every mover field of a form with its spot pick', () => {
    const form = new FormData()
    form.set('move:p1', 's9')
    form.set('place:r2', '')
    form.set('targetUnitId', 'u1')
    expect(parseMovers(form)).toEqual([
      { placementId: 'move:p1', targetSpotId: 's9' },
      { placementId: 'place:r2', targetSpotId: null },
    ])
  })

  const labels = { livesElsewhere: (c: string) => `wohnt in ${c}`, notHoused: 'noch ohne Platz' }
  const mover = {
    residentId: 'alex',
    name: 'Alex',
    placementId: 'pA',
    housingUnitId: 'u1',
    unitCode: 'AD-1',
  }

  it('offers linked people as co-movers, pre-ticked when they share the flat', () => {
    const offered = offeredMovers({
      mover,
      flatmates: [
        { ...mover, residentId: 'alex', placementId: 'pA' },
        {
          residentId: 'diana',
          name: 'Diana',
          placementId: 'pD',
          housingUnitId: 'u1',
          unitCode: null,
        },
        { residentId: 'max', name: 'Max', placementId: 'pM', housingUnitId: 'u1', unitCode: null },
      ],
      linked: [
        {
          residentId: 'diana',
          name: 'Diana',
          placementId: 'pD',
          housingUnitId: 'u1',
          unitCode: 'AD-1',
          kindLabel: 'Partner*in',
        },
        {
          residentId: 'sam',
          name: 'Sam',
          placementId: 'pS',
          housingUnitId: 'u2',
          unitCode: 'B-2',
          kindLabel: 'Familienmitglied',
        },
        {
          residentId: 'kim',
          name: 'Kim',
          placementId: null,
          housingUnitId: null,
          unitCode: null,
          kindLabel: 'Familienmitglied',
        },
      ],
      labels,
    })
    expect(offered.map((m) => [m.key, m.fixed, m.preselected])).toEqual([
      ['move:pA', true, true],
      ['move:pD', false, true], // linked, same flat → ticked
      ['move:pM', false, false], // flatmate, not linked → offered
      ['move:pS', false, false], // linked, lives elsewhere → offered
      ['place:kim', false, false], // linked, not housed → offered to be placed along
    ])
    expect(offered.find((m) => m.residentId === 'sam')?.note).toBe(
      'Familienmitglied · wohnt in B-2',
    )
    expect(offered.find((m) => m.residentId === 'kim')?.note).toBe(
      'Familienmitglied · noch ohne Platz',
    )
  })

  it('never offers a linked person who has left as a co-mover', () => {
    const offered = offeredMovers({
      mover,
      flatmates: [],
      linked: [
        {
          residentId: 'lou',
          name: 'Lou',
          placementId: null,
          housingUnitId: null,
          unitCode: null,
          kindLabel: 'Familienmitglied',
          hasLeft: true,
        },
        {
          residentId: 'kim',
          name: 'Kim',
          placementId: null,
          housingUnitId: null,
          unitCode: null,
          kindLabel: 'Familienmitglied',
          hasLeft: false,
        },
      ],
      labels,
    })
    expect(offered.map((m) => m.key)).toEqual(['move:pA', 'place:kim'])
  })

  it('offers a stranded mover as `place:` with their linked people unticked', () => {
    const offered = offeredMovers({
      mover: {
        residentId: 'diana',
        name: 'Diana',
        placementId: null,
        housingUnitId: null,
        unitCode: null,
      },
      flatmates: [],
      linked: [
        {
          residentId: 'alex',
          name: 'Alex',
          placementId: 'pA',
          housingUnitId: 'u1',
          unitCode: 'AD-1',
          kindLabel: 'Partner*in',
        },
      ],
      labels,
    })
    expect(offered.map((m) => [m.key, m.fixed, m.preselected])).toEqual([
      ['place:diana', true, true],
      ['move:pA', false, false],
    ])
  })
})

describe('resident links — pure rules', () => {
  it('stores a pair in one order, whichever side records it', () => {
    expect(orderedPair('b', 'a')).toEqual({ residentId: 'a', linkedResidentId: 'b' })
    expect(orderedPair('a', 'b')).toEqual({ residentId: 'a', linkedResidentId: 'b' })
    expect(otherOf({ residentId: 'a', linkedResidentId: 'b' }, 'a')).toBe('b')
    expect(otherOf({ residentId: 'a', linkedResidentId: 'b' }, 'b')).toBe('a')
  })

  it('refuses a self-link and an unknown kind', () => {
    expect(linkRefusal('a', 'a', 'PARTNER')).toBe('self')
    expect(linkRefusal('a', 'b', 'NEIGHBOUR')).toBe('kind')
    expect(linkRefusal('a', 'b', 'FAMILY')).toBeNull()
  })

  it('puts a linked person where they will live, else where they live', () => {
    const map = togetherUnits([
      { residentId: 'alex', name: 'Alex', activeUnitId: 'u1', approvedTargetUnitId: null },
      { residentId: 'sam', name: 'Sam', activeUnitId: 'u1', approvedTargetUnitId: 'u3' },
      { residentId: 'kim', name: 'Kim', activeUnitId: null, approvedTargetUnitId: null },
    ])
    expect([...map.entries()]).toEqual([
      ['u1', ['Alex']],
      ['u3', ['Sam']],
    ])
  })
})
