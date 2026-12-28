import { CALL_OUTCOMES, guideProblems, problemsOf } from '@bitbaum/adminkit/growth'
import { callGuide, customerPath, promisedLetter } from '../call-guide'

const VALUES = {
  name: 'Frau Beispiel',
  sender: 'Kim Muster',
  site: 'https://demo.example',
  password: 'geheim',
  presentation: null,
}
const called = (outcome: string) => ({
  calls: [{ at: '2026-12-28T10:00:00.000Z', outcome }],
  touches: [] as { at: string }[],
  stage: 'replied',
})

describe('the phone guide', () => {
  it.each([undefined, 'Frau Beispiel'])('can be spoken and leads somewhere (%s)', (person) => {
    const guide = callGuide('Kim Muster', person)
    expect(guideProblems(guide)).toEqual([])
    expect(JSON.stringify(guide)).not.toMatch(/ß|CHF|Franken|\d\s?%|bewährt/)
  })

  it('leads to every result of a call except the two noted by hand', () => {
    const ends = new Set(
      callGuide('Kim Muster').steps.flatMap((step) => (step.answers ?? []).map((a) => a.outcome)),
    )
    expect(CALL_OUTCOMES.filter((outcome) => !ends.has(outcome))).toEqual([
      'interested',
      'unreached',
    ])
  })
})

describe('the mail promised on the phone', () => {
  it('is ready to send, and gone once it was sent', () => {
    const draft = promisedLetter(called('info'), VALUES)
    expect(draft && problemsOf(draft)).toEqual([])
    const sent = { ...called('info'), touches: [{ at: '2026-12-28T10:05:00.000Z' }] }
    expect(promisedLetter(sent, VALUES)).toBeNull()
  })

  it('cannot go out while the day of a meeting is missing', () => {
    const draft = promisedLetter(called('meeting'), VALUES)
    expect(draft && problemsOf(draft)).toContain('unfilled-slot')
  })

  it.each(['no', 'later', 'unreached'])('is not owed after "%s"', (outcome) => {
    expect(promisedLetter(called(outcome), VALUES)).toBeNull()
  })
})

it('the path shows each step once, with letters that can be sent', () => {
  const steps = customerPath(VALUES)
  expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length)
  for (const step of steps) if (step.mail) expect(problemsOf(step.mail)).toEqual([])
})
