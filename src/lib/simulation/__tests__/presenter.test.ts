import { DEMO_PERSONAS, personaByKey } from '../personas'
import { personaForSide, presenterLanding, presenterRoleOf } from '../presenter'

const persona = (key: string) => personaByKey(key)!

describe('switching between the two sides of the demo', () => {
  it.each([
    ['/messages', '/portal/messages'],
    ['/messages/sim-resident-1', '/portal/messages'],
    ['/chores', '/portal/chores'],
    ['/housing/sim-unit-a01', '/portal/apartment'],
    ['/analytics', '/portal'],
  ])('from %s the client side opens %s', (from, to) => {
    expect(presenterLanding(persona('klient'), from)).toBe(to)
  })

  it('returns to the page the team works on, when that role has it', () => {
    expect(presenterLanding(persona('betreuung'), '/portal/messages')).toBe('/messages')
    // An inspector has no messages: home, never a refusal in front of an audience.
    expect(presenterLanding(persona('inspektion'), '/portal/messages')).toBe('/')
  })

  it('never lands on an address somebody else chose', () => {
    for (const from of ['https://example.org', '//example.org/messages', '/messagesX', '']) {
      expect(presenterLanding(persona('betreuung'), from)).toBe('/')
      expect(presenterLanding(persona('klient'), from)).toBe('/portal')
    }
  })

  it('remembers the staff role, and never takes the client for one', () => {
    expect(personaForSide('staff', 'jobcoach')?.key).toBe('jobcoach')
    expect(personaForSide('staff', 'klient')?.key).toBe('betreuung')
    expect(personaForSide('staff', 'nobody')?.key).toBe('betreuung')
    expect(personaForSide('resident', 'jobcoach')?.side).toBe('resident')
  })

  it('recognises every staff persona from its session', () => {
    for (const { key, role, isSystemAdmin } of DEMO_PERSONAS.filter((p) => p.side === 'staff')) {
      expect(presenterRoleOf({ role: role!, isSystemAdmin })).toBe(key)
    }
  })
})
