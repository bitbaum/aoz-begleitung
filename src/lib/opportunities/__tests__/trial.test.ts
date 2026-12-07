import { readFileSync } from 'fs'
import { join } from 'path'
import {
  TRIAL_CHECK_IN_WINDOW_DAYS,
  TRIAL_END_REASONS,
  TRIAL_END_REASON_LABELS,
  correctionText,
  needsCorrection,
  parseEndReason,
  trialCheckInDue,
} from '../trial'

const day = (iso: string) => new Date(`${iso}T10:00:00Z`)

describe('when the trial check-in is offered', () => {
  const started = { stage: 'STARTED' as const, stageChangedAt: day('2026-12-01') }

  it('not on the first day, from the day after, for two weeks', () => {
    expect(trialCheckInDue(started, false, day('2026-12-01'))).toBe(false)
    expect(trialCheckInDue(started, false, day('2026-12-02'))).toBe(true)
    expect(trialCheckInDue(started, false, day('2026-12-15'))).toBe(true)
    expect(
      trialCheckInDue(started, false, day(`2026-12-${String(1 + TRIAL_CHECK_IN_WINDOW_DAYS + 1)}`)),
    ).toBe(false)
  })

  it('only for a started placement, and only once', () => {
    expect(trialCheckInDue({ ...started, stage: 'ACCEPTED' }, false, day('2026-12-03'))).toBe(false)
    expect(trialCheckInDue(started, true, day('2026-12-03'))).toBe(false)
  })
})

describe('a check-in that says the listing is wrong raises a correction', () => {
  it('on an explicit "listing wrong" or a "did not match"', () => {
    expect(needsCorrection({ matchesDescription: 'YES', listingWrong: true })).toBe(true)
    expect(needsCorrection({ matchesDescription: 'NO', listingWrong: false })).toBe(true)
  })

  it('not on "partly" alone — that is the texture of a first day', () => {
    expect(needsCorrection({ matchesDescription: 'PARTLY', listingWrong: false })).toBe(false)
    expect(needsCorrection({ matchesDescription: 'YES', listingWrong: false })).toBe(false)
  })

  it('carries the respondent’s words, or a neutral note', () => {
    expect(correctionText('CLIENT', ' 70 % Service ')).toBe('Klient*in (Check-in): 70 % Service')
    expect(correctionText('HOST', null)).toMatch(/^Einsatzort/)
  })
})

describe('ending a trial is never the client’s failure', () => {
  it('has exactly two reasons, both about the place or the circumstances', () => {
    expect([...TRIAL_END_REASONS]).toEqual(['DIFFERED_FROM_DESCRIPTION', 'OTHER'])
    for (const reason of TRIAL_END_REASONS) {
      expect(TRIAL_END_REASON_LABELS[reason]).not.toMatch(
        /aufgegeben|abgebrochen|ungeeignet|nicht geeignet|Versagen|Schuld/i,
      )
    }
  })

  it('parses only those reasons', () => {
    expect(parseEndReason('OTHER')).toBe('OTHER')
    expect(parseEndReason('GAVE_UP')).toBeNull()
    expect(parseEndReason(null)).toBeNull()
  })

  it('the staff action stores the reason only on a move to ENDED', () => {
    const source = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'src/lib/actions/opportunities.ts'),
      'utf8',
    )
    expect(source).toMatch(
      /stage === 'ENDED' \? parseEndReason\(formData\.get\('endReason'\)\) : null/,
    )
  })
})
