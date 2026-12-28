import { GOAL_IDS } from '@/lib/config/goals'
import { nextStep, type GoalFacts } from '../next-step'

const nothingYet: GoalFacts = {
  germanRunning: false,
  germanOffers: false,
  proposals: 0,
  underWay: { work: false, training: false, helping: false },
  hasCareerProfile: false,
  interviewPractised: false,
  tandem: 'none',
  permit: 'missing',
  housingAppointment: false,
}

it.each(GOAL_IDS)('%s always has a step inside the portal', (goal) => {
  expect(nextStep(goal, nothingYet).href).toMatch(/^\/portal\//)
})

it('offers a person to practise German with while there is no course', () => {
  expect(nextStep('GERMAN', nothingYet).href).toBe('/portal/tandem')
  expect(nextStep('GERMAN', { ...nothingYet, germanOffers: true }).textKey).toBe(
    'goals.step.findCourse',
  )
  expect(
    nextStep('GERMAN', { ...nothingYet, germanOffers: true, germanRunning: true }).textKey,
  ).toBe('goals.step.courseRuns')
})

it('leads to work in order: answer, prepare while waiting, say who you are, look', () => {
  const working = { ...nothingYet, underWay: { ...nothingYet.underWay, work: true } }
  expect(nextStep('WORK', { ...working, proposals: 1 }).textKey).toBe('goals.step.answerProposal')
  expect(nextStep('WORK', working).href).toBe('/portal/arbeit')
  expect(nextStep('WORK', { ...working, interviewPractised: true }).textKey).toBe(
    'goals.step.seeApplication',
  )
  expect(nextStep('WORK', nothingYet).textKey).toBe('goals.step.careerProfile')
  expect(nextStep('WORK', { ...nothingYet, hasCareerProfile: true }).href).toContain(
    'kind=EMPLOYMENT',
  )
})

it('does not mistake a job application for an apprenticeship', () => {
  const facts = {
    ...nothingYet,
    hasCareerProfile: true,
    underWay: { ...nothingYet.underWay, work: true },
  }
  expect(nextStep('TRAINING', facts).textKey).toBe('goals.step.findTraining')
})
