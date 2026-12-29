import { interviewProblems, KNOWN_CADENCE, problemsOf } from '@bitbaum/adminkit/growth'
import {
  conversationGuide,
  demoFor,
  DESK_OPTIONS,
  invitation,
  isDesk,
  thanks,
  type Address,
  type DeskKey,
} from '../conversations'
import { personaByKey } from '@/lib/simulation/personas'

const people = DESK_OPTIONS.flatMap(({ value }) =>
  (['du', 'sie'] as const).map((address) => [value as DeskKey, address] as const),
)
const values = (desk: DeskKey, address: Address) => ({
  desk,
  address,
  name: 'Erika',
  sender: 'Kim Muster',
  site: 'https://demo.example',
  password: 'geheim',
})
/** Words that only fit the other way of speaking. */
const WRONG = {
  du: /\b(Ihnen|Ihre[mnrs]?|Sie (?:mir|sich|es|das|dann))\b|\b(?:Haben|Hätten|Denken) Sie\b/,
  sie: /\b(du|dir|dich|dein\w*|euch|ihr)\b/,
}

describe.each(people)('somebody from «%s», spoken to with «%s»', (desk, address) => {
  it('gets an invitation and a reminder that can go out', () => {
    for (const step of KNOWN_CADENCE.keys()) {
      const draft = invitation(step, values(desk, address))
      expect(problemsOf(draft, { needsLink: false })).toEqual([])
      expect(draft.body).toContain('Erika')
      expect(draft.subject + draft.body).not.toMatch(WRONG[address])
    }
  })

  it('is asked about their work before the demo, and thanked with the way in', () => {
    const guide = conversationGuide(values(desk, address))
    expect(interviewProblems(guide)).toEqual([])
    expect(JSON.stringify(guide.parts)).not.toMatch(WRONG[address])
    const draft = thanks(values(desk, address), 'Ich zeige es am Montag noch einmal.')
    expect(problemsOf(draft)).toEqual([])
    expect(draft.body).toContain(demoFor('https://demo.example', desk))
    expect(draft.body).not.toMatch(WRONG[address])
  })

  it('opens the demo in a role that exists', () => {
    const persona = new URL(demoFor('https://demo.example', desk)).searchParams.get('rolle')
    expect(personaByKey(persona ?? '')).toBeTruthy()
  })
})

it('knows its own desks only', () => {
  expect(isDesk('jobcoach')).toBe(true)
  expect(isDesk('toString')).toBe(false)
  expect(isDesk(null)).toBe(false)
})

it('nobody is told that nothing will be sold to them', () => {
  const all = people.map(([desk, address]) => invitation(0, values(desk, address)).body).join(' ')
  expect(all).toContain('zeigen')
  expect(all).not.toMatch(/nichts verkaufen|unverbindlich|ß|CHF/)
})
