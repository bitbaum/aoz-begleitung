import { describe, expect, it } from 'vitest'
import { MOVE_IN_ITEMS, MOVE_IN_ITEM_IDS } from '@/lib/config/move-in'
import { transferRequestStatus } from '@/lib/db'
import { checklistFor, hasMoveInChecklist, progressOf, residentPart } from '../move-in'
import {
  CANCELLABLE_TRANSFER_STATUSES,
  canCancelTransferRequest,
  canCompleteTransferRequest,
  NewUnitInputSchema,
  newUnitRows,
  planMoves,
  type TransferRequestStatusId,
} from '../transfer'

const DAY = 86_400_000
const now = new Date('2026-12-07T12:00:00Z')

describe('move-in checklist', () => {
  it('exists for an active placement inside the window only', () => {
    expect(
      hasMoveInChecklist({ status: 'ACTIVE', startDate: new Date(now.getTime() - 3 * DAY) }, now),
    ).toBe(true)
    expect(
      hasMoveInChecklist({ status: 'ACTIVE', startDate: new Date(now.getTime() - 31 * DAY) }, now),
    ).toBe(false)
    expect(
      hasMoveInChecklist({ status: 'ENDED', startDate: new Date(now.getTime() - 3 * DAY) }, now),
    ).toBe(false)
    // Starting tomorrow is not a move-in yet.
    expect(
      hasMoveInChecklist({ status: 'ACTIVE', startDate: new Date(now.getTime() + DAY) }, now),
    ).toBe(false)
  })

  it('lists every configured item, ticked only from its own placement', () => {
    const entries = checklistFor('p1', [
      { placementId: 'p1', item: 'keys', doneAt: now },
      { placementId: 'p2', item: 'houseRules', doneAt: now },
    ])
    expect(entries.map((e) => e.id)).toEqual([...MOVE_IN_ITEM_IDS])
    expect(entries.filter((e) => e.doneAt).map((e) => e.id)).toEqual(['keys'])
    expect(progressOf(entries)).toEqual({ done: 1, total: MOVE_IN_ITEMS.length, complete: false })
  })

  it('is complete when every item is ticked', () => {
    const ticks = MOVE_IN_ITEM_IDS.map((item) => ({ placementId: 'p1', item, doneAt: now }))
    expect(progressOf(checklistFor('p1', ticks)).complete).toBe(true)
  })

  it('shows the newcomer their own part, house rules first', () => {
    const part = residentPart(checklistFor('p1', []))
    expect(part[0].id).toBe('houseRules')
    expect(part[0].portalHref).toBe('/portal/rules')
    expect(part.map((e) => e.id)).not.toContain('moveInInspection')
  })
})

describe('transfer request lifecycle', () => {
  const all = transferRequestStatus.enumValues as TransferRequestStatusId[]

  it('completes only an approved request', () => {
    expect(all.filter(canCompleteTransferRequest)).toEqual(['APPROVED'])
  })

  it('cancels only one nobody has carried out or decided against', () => {
    expect(all.filter(canCancelTransferRequest)).toEqual(['PENDING', 'APPROVED'])
    expect([...CANCELLABLE_TRANSFER_STATUSES]).toEqual(['PENDING', 'APPROVED'])
  })
})

describe('planMoves — one person or a household together', () => {
  it('fills free spots in order for movers without a pick', () => {
    expect(planMoves([{ placementId: 'a' }, { placementId: 'b' }], ['s1', 's2', 's3'])).toEqual({
      ok: true,
      moves: [
        { placementId: 'a', targetSpotId: 's1' },
        { placementId: 'b', targetSpotId: 's2' },
      ],
    })
  })

  it('keeps chosen spots and gives the rest what is left', () => {
    expect(
      planMoves(
        [
          { placementId: 'a', targetSpotId: null },
          { placementId: 'b', targetSpotId: 's1' },
        ],
        ['s1', 's2'],
      ),
    ).toEqual({
      ok: true,
      moves: [
        { placementId: 'a', targetSpotId: 's2' },
        { placementId: 'b', targetSpotId: 's1' },
      ],
    })
  })

  it.each([
    ['nobody', [], ['s1'], 'empty'],
    [
      'the same person twice',
      [{ placementId: 'a' }, { placementId: 'a' }],
      ['s1', 's2'],
      'duplicatePlacement',
    ],
    [
      'two people on one spot',
      [
        { placementId: 'a', targetSpotId: 's1' },
        { placementId: 'b', targetSpotId: 's1' },
      ],
      ['s1', 's2'],
      'duplicateSpot',
    ],
    [
      'a spot that is not free',
      [{ placementId: 'a', targetSpotId: 'gone' }],
      ['s1'],
      'unavailable',
    ],
    ['more people than spots', [{ placementId: 'a' }, { placementId: 'b' }], ['s1'], 'noSpot'],
  ])('refuses %s', (_label, moves, spots, error) => {
    expect(planMoves(moves, spots)).toEqual({ ok: false, error })
  })
})

describe('a unit created on the way', () => {
  it('validates the three things the move needs', () => {
    expect(
      NewUnitInputSchema.safeParse({ code: 'ZH-12', address: 'Musterweg 1', rooms: '2' }).success,
    ).toBe(true)
    expect(
      NewUnitInputSchema.safeParse({ code: '', address: 'Musterweg 1', rooms: 2 }).success,
    ).toBe(false)
    expect(
      NewUnitInputSchema.safeParse({ code: 'A B', address: 'Musterweg 1', rooms: 2 }).success,
    ).toBe(false)
    expect(
      NewUnitInputSchema.safeParse({ code: 'A', address: 'Musterweg 1', rooms: 0 }).success,
    ).toBe(false)
    expect(
      NewUnitInputSchema.safeParse({ code: 'A', address: 'Musterweg 1', rooms: 13 }).success,
    ).toBe(false)
  })

  it('creates one free private room per room', () => {
    const { unit, spots } = newUnitRows({ code: 'ZH-12', address: 'Musterweg 1', rooms: 2 })
    expect(unit).toMatchObject({ code: 'ZH-12', totalRooms: 2, totalBeds: 2, status: 'AVAILABLE' })
    expect(spots).toEqual([
      { code: 'Z1', label: 'Zimmer 1', type: 'PRIVATE_ROOM', status: 'AVAILABLE' },
      { code: 'Z2', label: 'Zimmer 2', type: 'PRIVATE_ROOM', status: 'AVAILABLE' },
    ])
  })
})
