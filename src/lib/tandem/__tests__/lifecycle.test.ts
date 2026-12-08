import { describe, expect, it } from 'vitest'
import {
  agree,
  checkMeetingNote,
  endTandem,
  mayLogMeeting,
  moveVolunteer,
  volunteerViewOfRequest,
  type TandemState,
} from '@/lib/tandem/lifecycle'

const proposed: TandemState = {
  status: 'PROPOSED',
  clientAgreedAt: null,
  volunteerAgreedAt: null,
  startsOn: null,
  reviewOn: null,
  endedAt: null,
  endedBy: null,
}
const now = new Date('2026-12-07T10:00:00Z')

describe('vetting', () => {
  it('becomes VETTED only once the intro talk and the code of conduct are noted', () => {
    expect(moveVolunteer('APPLIED', 'VETTED', ['INTRO_TALK'])).toEqual({
      ok: false,
      reason: 'CHECKS_MISSING',
    })
    expect(moveVolunteer('APPLIED', 'VETTED', ['INTRO_TALK', 'CODE_OF_CONDUCT'])).toEqual({
      ok: true,
      to: 'VETTED',
    })
  })

  it('cannot skip vetting or come back from DECLINED', () => {
    expect(moveVolunteer('APPLIED', 'ACTIVE', ['INTRO_TALK', 'CODE_OF_CONDUCT']).ok).toBe(false)
    expect(moveVolunteer('DECLINED', 'VETTED', ['INTRO_TALK', 'CODE_OF_CONDUCT']).ok).toBe(false)
    expect(moveVolunteer('PAUSED', 'ACTIVE', []).ok).toBe(true)
  })
})

describe('both say yes before anything is shared', () => {
  it('one yes is not enough', () => {
    const one = agree(proposed, 'CLIENT', now)!
    expect(one.status).toBe('PROPOSED')
    expect(volunteerViewOfRequest(one, request).shownName).toBeNull()
  })

  it('the second yes starts it, with a start and a review date', () => {
    const both = agree(agree(proposed, 'VOLUNTEER', now)!, 'CLIENT', now)!
    expect(both).toMatchObject({ status: 'ACTIVE', startsOn: '2026-12-07', reviewOn: '2027-01-18' })
  })

  it('a yes on an ended tandem does nothing', () => {
    expect(agree(endTandem(proposed, 'CLIENT', now)!, 'VOLUNTEER', now)).toBeNull()
  })
})

const request = {
  shownName: 'Semhar',
  wants: ['CONVERSATION'],
  languages: ['de'],
  availability: ['WEEKEND'],
  area: 'Altstetten',
  note: 'Ich möchte für die Arbeit üben.',
}

describe('what a volunteer sees', () => {
  it('before both agreed: what is needed to decide, no name, no area, no note', () => {
    expect(volunteerViewOfRequest(proposed, request)).toEqual({
      shownName: null,
      wants: ['CONVERSATION'],
      languages: ['de'],
      availability: ['WEEKEND'],
      area: null,
      note: null,
    })
  })

  it('after both agreed: the first name and what the client chose to share', () => {
    const view = volunteerViewOfRequest({ status: 'ACTIVE' }, request)
    expect(view.shownName).toBe('Semhar')
    expect(view.note).toBe(request.note)
  })

  it('carries no field beyond the request — the dossier is unreachable through it', () => {
    const view = volunteerViewOfRequest({ status: 'ACTIVE' }, {
      ...request,
      permit: 'F',
      housingUnit: 'X',
    } as typeof request)
    expect(Object.keys(view).sort()).toEqual(
      ['area', 'availability', 'languages', 'note', 'shownName', 'wants'].sort(),
    )
  })
})

describe('ending and the meeting log', () => {
  it('either side ends it at any time, and no reason is recorded', () => {
    const ended = endTandem({ ...proposed, status: 'ACTIVE' }, 'VOLUNTEER', now)!
    expect(ended).toMatchObject({ status: 'ENDED', endedBy: 'VOLUNTEER' })
    expect(Object.keys(ended)).not.toContain('reason')
    expect(endTandem(ended, 'CLIENT', now)).toBeNull()
  })

  it('logs meetings only while running', () => {
    expect(mayLogMeeting({ status: 'ACTIVE' })).toBe(true)
    expect(mayLogMeeting({ status: 'PROPOSED' })).toBe(false)
    expect(mayLogMeeting({ status: 'ENDED' })).toBe(false)
  })

  it('keeps the log to two short lines', () => {
    expect(checkMeetingNote('  Getroffen, Deutsch geübt \n')).toEqual({
      ok: true,
      note: 'Getroffen, Deutsch geübt',
    })
    expect(checkMeetingNote('eins\nzwei\ndrei')).toEqual({ ok: false, reason: 'TOO_LONG' })
    expect(checkMeetingNote('x'.repeat(161))).toEqual({ ok: false, reason: 'TOO_LONG' })
    expect(checkMeetingNote('  \n ')).toEqual({ ok: false, reason: 'EMPTY' })
  })
})
