import { describe, expect, it } from 'vitest'
import { goneQuiet } from '../quiet'

const now = new Date('2026-12-28T09:00:00Z')
const changed = (days: number) => new Date(now.getTime() - days * 86_400_000)

describe('an application that went quiet', () => {
  it('is asked about after its time, and not before', () => {
    expect(goneQuiet({ stage: 'APPLIED', stageChangedAt: changed(9) }, now)).toBeNull()
    expect(goneQuiet({ stage: 'APPLIED', stageChangedAt: changed(12) }, now)?.since).toEqual(
      changed(2),
    )
  })

  it('does not end with the start of the job', () => {
    expect(goneQuiet({ stage: 'STARTED', stageChangedAt: changed(15) }, now)?.question).toBe(
      'Gestartet: Wie läuft es?',
    )
  })

  it('leaves a finished one alone', () => {
    expect(goneQuiet({ stage: 'DECLINED', stageChangedAt: changed(90) }, now)).toBeNull()
  })
})
