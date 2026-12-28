/**
 * The one thing a client can do now for a goal they chose. Pure: the facts
 * come from `queries.ts`, and every step leads to a page where it can be done.
 */
import type { GoalId } from '@/lib/config/goals'
import type { MessageKey } from '@/lib/i18n/dictionaries/de'

export interface GoalFacts {
  /** A language course they are in. */
  germanRunning: boolean
  /** There are language courses to choose from. */
  germanOffers: boolean
  /** A place the team proposed and nobody has answered. */
  proposals: number
  /** Their own applications still under way, by what they lead to. */
  underWay: { work: boolean; training: boolean; helping: boolean }
  hasCareerProfile: boolean
  /** The usual interview questions are practised. */
  interviewPractised: boolean
  tandem: 'none' | 'asked' | 'proposed' | 'active'
  /** The residence permit they entered: nothing, no date, soon over, fine. */
  permit: 'missing' | 'undated' | 'expiring' | 'fine'
  /** An appointment about housing is planned. */
  housingAppointment: boolean
}

export interface GoalStep {
  textKey: MessageKey
  href: string
}

const PLACES = '/portal/opportunities'

/** Work and training go the same way: answer, prepare while waiting, say who you are, look. */
function placeStep(underWay: boolean, facts: GoalFacts, kind: string, look: MessageKey): GoalStep {
  if (facts.proposals > 0) return { textKey: 'goals.step.answerProposal', href: PLACES }
  if (underWay && !facts.interviewPractised) {
    return { textKey: 'goals.step.getReady', href: '/portal/arbeit' }
  }
  if (underWay) return { textKey: 'goals.step.seeApplication', href: PLACES }
  if (!facts.hasCareerProfile) {
    return { textKey: 'goals.step.careerProfile', href: '/portal/profile/career' }
  }
  return { textKey: look, href: `${PLACES}?kind=${kind}` }
}

const STEPS: Record<GoalId, (facts: GoalFacts) => GoalStep> = {
  GERMAN: (facts) => {
    if (facts.germanRunning) return { textKey: 'goals.step.courseRuns', href: '/portal/learning' }
    if (facts.germanOffers) {
      return { textKey: 'goals.step.findCourse', href: '/portal/learning#courses' }
    }
    return { textKey: 'goals.step.practiseGerman', href: '/portal/tandem' }
  },
  WORK: (facts) => placeStep(facts.underWay.work, facts, 'EMPLOYMENT', 'goals.step.findWork'),
  TRAINING: (facts) =>
    placeStep(facts.underWay.training, facts, 'APPRENTICESHIP', 'goals.step.findTraining'),
  OWN_HOME: (facts) =>
    facts.housingAppointment
      ? { textKey: 'goals.step.appointmentSet', href: '/portal/team#termine' }
      : { textKey: 'goals.step.askHousing', href: '/portal/team#termine' },
  PAPERS: (facts) => {
    const key = {
      missing: 'goals.step.permitMissing',
      undated: 'goals.step.permitDate',
      expiring: 'goals.step.permitExpiring',
      fine: 'goals.step.permitFine',
    } as const
    return { textKey: key[facts.permit], href: '/portal/unterlagen' }
  },
  PEOPLE: (facts) => {
    const key = {
      none: 'goals.step.askTandem',
      asked: 'goals.step.tandemAsked',
      proposed: 'goals.step.answerTandem',
      active: 'goals.step.meetTandem',
    } as const
    return { textKey: key[facts.tandem], href: '/portal/tandem' }
  },
  HELPING: (facts) =>
    facts.underWay.helping
      ? { textKey: 'goals.step.seeApplication', href: PLACES }
      : { textKey: 'goals.step.findHelping', href: `${PLACES}?kind=VOLUNTEERING` },
}

export function nextStep(goal: GoalId, facts: GoalFacts): GoalStep {
  return STEPS[goal](facts)
}
