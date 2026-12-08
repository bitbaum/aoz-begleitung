/**
 * Staff see «Vorgeschlagen» for a place they proposed that the client has not
 * answered (dogfooding 2026-12-08: the card said «Interessiert»). One rule
 * with the portal's PROPOSED_TO_YOU.
 */
import { STAFF_STAGE_LABELS } from '@/lib/config/opportunities'
import { residentNextStep, staffStage } from '../pipeline'

describe('staffStage', () => {
  it('an unanswered staff proposal is «Vorgeschlagen», not «Interessiert»', () => {
    const thread = {
      stage: 'INTERESTED' as const,
      createdBy: 'STAFF' as const,
      residentAnswer: null,
    }
    expect(staffStage(thread)).toBe('PROPOSED')
    expect(STAFF_STAGE_LABELS[staffStage(thread)]).toBe('Vorgeschlagen')
  })

  it('a client who said yes, or asked themselves, is «Interessiert»', () => {
    expect(
      staffStage({ stage: 'INTERESTED', createdBy: 'STAFF', residentAnswer: 'ACCEPTED' }),
    ).toBe('INTERESTED')
    expect(staffStage({ stage: 'INTERESTED', createdBy: 'RESIDENT', residentAnswer: null })).toBe(
      'INTERESTED',
    )
  })

  it('later stages are shown as stored', () => {
    expect(staffStage({ stage: 'APPLIED', createdBy: 'STAFF', residentAnswer: null })).toBe(
      'APPLIED',
    )
  })

  it('agrees with the portal: PROPOSED exactly when the client sees PROPOSED_TO_YOU', () => {
    const cases = [
      { stage: 'INTERESTED', createdBy: 'STAFF', residentAnswer: null },
      { stage: 'INTERESTED', createdBy: 'STAFF', residentAnswer: 'ACCEPTED' },
      { stage: 'INTERESTED', createdBy: 'RESIDENT', residentAnswer: null },
      { stage: 'APPLIED', createdBy: 'STAFF', residentAnswer: null },
      { stage: 'DECLINED', createdBy: 'STAFF', residentAnswer: 'DECLINED' },
    ] as const
    for (const c of cases) {
      expect(staffStage(c) === 'PROPOSED').toBe(residentNextStep(c) === 'PROPOSED_TO_YOU')
    }
  })
})
