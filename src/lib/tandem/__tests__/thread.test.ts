/** The tandem pair thread: who reads, who writes, who is told. */
import {
  memberParty,
  tandemMailPeriodKey,
  tandemMailRecipient,
  tandemThreadAccess,
  unreadByTandem,
  type TandemThreadSubject,
  type TandemThreadViewer,
} from '../thread'

const TANDEM: TandemThreadSubject = {
  id: 't1',
  status: 'ACTIVE',
  residentId: 'r1',
  volunteerId: 'v1',
  volunteerUserId: 'u1',
  residentSimulated: false,
  volunteerSimulated: false,
}
const CLIENT: TandemThreadViewer = { kind: 'CLIENT', residentId: 'r1', isSimulated: false }
const VOLUNTEER: TandemThreadViewer = {
  kind: 'VOLUNTEER',
  volunteerId: 'v1',
  userId: 'u1',
  isSimulated: false,
}
const COORDINATOR: TandemThreadViewer = { kind: 'COORDINATOR', isSimulated: false }

describe('membership', () => {
  it('the client and the volunteer of an ACTIVE tandem may write', () => {
    expect(tandemThreadAccess(TANDEM, CLIENT)).toBe('write')
    expect(tandemThreadAccess(TANDEM, VOLUNTEER)).toBe('write')
  })

  it('the coordination reads and never writes', () => {
    expect(tandemThreadAccess(TANDEM, COORDINATOR)).toBe('read')
    expect(memberParty(COORDINATOR)).toBeNull()
  })

  it('a third party gets nothing — another client, another volunteer', () => {
    expect(tandemThreadAccess(TANDEM, { ...CLIENT, residentId: 'r2' })).toBeNull()
    expect(tandemThreadAccess(TANDEM, { ...VOLUNTEER, volunteerId: 'v2', userId: 'u2' })).toBeNull()
  })

  it('a volunteer row reached through a different account gets nothing', () => {
    expect(tandemThreadAccess(TANDEM, { ...VOLUNTEER, userId: 'u-other' })).toBeNull()
  })

  it('members write as themselves: client as resident, volunteer as their account', () => {
    expect(memberParty(CLIENT)).toEqual({ kind: 'resident', residentId: 'r1' })
    expect(memberParty(VOLUNTEER)).toEqual({ kind: 'staff', userId: 'u1' })
  })
})

describe('ACTIVE only', () => {
  it.each(['PROPOSED', 'ENDED'] as const)('a %s tandem is closed to both members', (status) => {
    expect(tandemThreadAccess({ ...TANDEM, status }, CLIENT)).toBeNull()
    expect(tandemThreadAccess({ ...TANDEM, status }, VOLUNTEER)).toBeNull()
  })

  it('the coordination may still read an ended tandem (safeguarding after the fact)', () => {
    expect(tandemThreadAccess({ ...TANDEM, status: 'ENDED' }, COORDINATOR)).toBe('read')
  })
})

describe('two worlds', () => {
  const SIMULATED = { ...TANDEM, residentSimulated: true, volunteerSimulated: true }

  it('a simulated tandem is invisible from the real world', () => {
    expect(tandemThreadAccess(SIMULATED, COORDINATOR)).toBeNull()
    expect(tandemThreadAccess(SIMULATED, CLIENT)).toBeNull()
    expect(tandemThreadAccess(SIMULATED, VOLUNTEER)).toBeNull()
  })

  it('a real tandem is invisible from the simulated world', () => {
    expect(tandemThreadAccess(TANDEM, { ...COORDINATOR, isSimulated: true })).toBeNull()
    expect(tandemThreadAccess(TANDEM, { ...CLIENT, isSimulated: true })).toBeNull()
  })

  it('within the simulated world it works as usual', () => {
    expect(tandemThreadAccess(SIMULATED, { ...CLIENT, isSimulated: true })).toBe('write')
    expect(tandemThreadAccess(SIMULATED, { ...COORDINATOR, isSimulated: true })).toBe('read')
  })

  it('a pair spanning both worlds belongs to neither', () => {
    const mixed = { ...TANDEM, volunteerSimulated: true }
    expect(tandemThreadAccess(mixed, CLIENT)).toBeNull()
    expect(tandemThreadAccess(mixed, COORDINATOR)).toBeNull()
  })
})

describe('unread count', () => {
  const row = (tandemId: string, author: 'r1' | 'u1', readAt: Date | null = null) => ({
    tandemId,
    authorResidentId: author === 'r1' ? 'r1' : null,
    authorUserId: author === 'u1' ? 'u1' : null,
    readAt,
  })
  const rows = [row('t1', 'u1'), row('t1', 'u1'), row('t1', 'r1'), row('t2', 'u1', new Date())]

  it('counts the other member’s unread messages, per tandem', () => {
    expect(unreadByTandem(rows, { kind: 'resident', residentId: 'r1' })).toEqual(
      new Map([['t1', 2]]),
    )
  })

  it('never counts your own message as unread to you', () => {
    expect(unreadByTandem(rows, { kind: 'staff', userId: 'u1' })).toEqual(new Map([['t1', 1]]))
  })
})

describe('mail recipient and throttle', () => {
  it('tells the OTHER member', () => {
    expect(tandemMailRecipient(TANDEM, 'CLIENT')).toEqual({ kind: 'volunteer', userId: 'u1' })
    expect(tandemMailRecipient(TANDEM, 'VOLUNTEER')).toEqual({
      kind: 'resident',
      residentId: 'r1',
    })
  })

  it('never mails in the simulated world', () => {
    const simulated = { ...TANDEM, residentSimulated: true, volunteerSimulated: true }
    expect(tandemMailRecipient(simulated, 'CLIENT')).toBeNull()
    expect(tandemMailRecipient(simulated, 'VOLUNTEER')).toBeNull()
  })

  it('one period per tandem per day', () => {
    const morning = new Date('2026-12-08T07:00:00Z')
    const evening = new Date('2026-12-08T21:00:00Z')
    expect(tandemMailPeriodKey('t1', morning)).toBe(tandemMailPeriodKey('t1', evening))
    expect(tandemMailPeriodKey('t1', morning)).not.toBe(
      tandemMailPeriodKey('t1', new Date('2026-12-09T07:00:00Z')),
    )
    expect(tandemMailPeriodKey('t1', morning)).not.toBe(tandemMailPeriodKey('t2', morning))
  })
})
