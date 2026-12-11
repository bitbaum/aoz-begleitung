import { describe, expect, it } from 'vitest'
import { createTranslator } from '@/lib/i18n'
import {
  changeText,
  describeFrequency,
  fill,
  roundWhenText,
  splitAtName,
  turnReasonText,
} from '@/lib/i18n/chore-turn-labels'

const de = createTranslator('de')
const en = createTranslator('en')

describe('chore turn words', () => {
  it('describes each frequency in the reader’s language', () => {
    expect(describeFrequency(de, { kind: 'perWeek', times: 1 }, 'de-CH')).toBe('Wöchentlich')
    expect(describeFrequency(de, { kind: 'perWeek', times: 2 }, 'de-CH')).toBe('2× pro Woche')
    expect(describeFrequency(de, { kind: 'weekdays', days: [5, 2] }, 'de-CH')).toBe(
      'Jeweils Di und Fr',
    )
    expect(
      describeFrequency(en, { kind: 'everyNDays', every: 3, anchor: '2026-12-07' }, 'en'),
    ).toBe('Every 3 days')
  })

  it('says when: from, by, on the day, overdue', () => {
    const week = { windowStart: '2026-12-07', dueDate: '2026-12-13' }
    expect(roundWhenText(de, week, '2026-12-09', 'de-CH').text).toMatch(/^bis /)
    expect(roundWhenText(de, week, '2026-12-05', 'de-CH').text).toMatch(/^ab /)
    expect(
      roundWhenText(de, { windowStart: '2026-12-08', dueDate: '2026-12-08' }, '2026-12-08', 'de-CH')
        .text,
    ).toMatch(/^am /)
    expect(roundWhenText(de, week, '2026-12-15', 'de-CH').overdue).toBe(true)
  })

  it('gives a reason for every kind of turn, and none for no reason', () => {
    for (const reason of [
      { kind: 'only' },
      { kind: 'behind', balanceMinutes: -20 },
      { kind: 'leastRecent', lastTurn: null },
      { kind: 'swap', fromPersonId: 'a' },
      { kind: 'exempt', fromPersonId: 'a' },
      { kind: 'reassigned', fromPersonId: 'a', because: 'left' },
      { kind: 'reassigned', fromPersonId: 'a', because: 'away' },
      { kind: 'reassigned', fromPersonId: 'a', because: 'excluded' },
    ] as const) {
      expect(turnReasonText(de, reason)).toBeTruthy()
    }
    expect(turnReasonText(de, null)).toBeNull()
  })

  it('names the changed fields of an edit', () => {
    expect(changeText(de, 'EDITED', { frequency: {}, estimatedMinutes: {} }, 'de-CH')).toBe(
      'hat geändert: Rhythmus und Dauer',
    )
  })

  it('fills and splits placeholders', () => {
    expect(fill('«0» war am «1» fällig', 'Bad', 'Mo')).toBe('Bad war am Mo fällig')
    expect(splitAtName('«0» ist dran')).toEqual(['', ' ist dran'])
  })
})
