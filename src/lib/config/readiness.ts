/**
 * Getting ready for work: what helps before the first application, as facts a
 * person can look at and work on. There is no score and no «ready / not ready»:
 * somebody may apply with nothing ticked. Another field of work replaces the
 * questions and topics here; no component names one.
 */
import type { MessageKey } from '@/lib/i18n/dictionaries/de'

/** What a job interview here usually asks. */
export const INTERVIEW_QUESTIONS = ['about', 'why', 'good', 'before', 'busy', 'yours'] as const
export type InterviewQuestion = (typeof INTERVIEW_QUESTIONS)[number]

/** What newcomers are rarely told and employers take for granted. */
export const WORKPLACE_TOPICS = ['time', 'sick', 'ask', 'phone', 'contract', 'wrong'] as const
export type WorkplaceTopic = (typeof WORKPLACE_TOPICS)[number]

export const CV_ASKED = 'cv:asked'
export const CV_SEEN = 'cv:seen'
export const questionTopic = (id: InterviewQuestion) => `q:${id}` as const
export const workplaceTopic = (id: WorkplaceTopic) => `w:${id}` as const

export const ANSWER_MAX = 1000
export const FEEDBACK_MAX = 2000

export const READINESS_STEPS = [
  'goal',
  'cv',
  'german',
  'hours',
  'cvSeen',
  'interview',
  'workplace',
] as const
export type ReadinessStep = (typeof READINESS_STEPS)[number]

/** For the client: the words, and where it is done. */
export const READINESS_CLIENT: Record<ReadinessStep, { textKey: MessageKey; href: string }> = {
  goal: { textKey: 'ready.step.goal', href: '/portal/profile/career' },
  cv: { textKey: 'ready.step.cv', href: '/portal/profile/career' },
  german: { textKey: 'ready.step.german', href: '/portal/profile/career' },
  hours: { textKey: 'ready.step.hours', href: '/portal/profile/career' },
  cvSeen: { textKey: 'ready.step.cvSeen', href: '#cv' },
  interview: { textKey: 'ready.step.interview', href: '#interview' },
  workplace: { textKey: 'ready.step.workplace', href: '#workplace' },
}

/** For the team: what is there, or what can be done next about it. */
export const READINESS_STAFF: Record<ReadinessStep, { done: string; open: string }> = {
  goal: { done: 'Weiss, welche Arbeit gesucht wird', open: 'Gewünschte Arbeit besprechen' },
  cv: { done: 'Lebenslauf hat Inhalt', open: 'Lebenslauf gemeinsam ausfüllen' },
  german: { done: 'Deutschniveau angegeben', open: 'Deutschniveau eintragen lassen' },
  hours: { done: 'Stunden pro Woche angegeben', open: 'Mögliche Stunden pro Woche klären' },
  cvSeen: { done: 'Lebenslauf angeschaut', open: 'Lebenslauf anschauen und Rückmeldung geben' },
  interview: { done: 'Vorstellungsgespräch geübt', open: 'Vorstellungsgespräch üben' },
  workplace: { done: 'Kennt die Regeln bei der Arbeit', open: 'Regeln bei der Arbeit besprechen' },
}

/** The questions as the team practises them with somebody. */
export const INTERVIEW_STAFF: Record<InterviewQuestion, string> = {
  about: 'Erzählen Sie etwas über sich.',
  why: 'Warum möchten Sie bei uns arbeiten?',
  good: 'Was können Sie besonders gut?',
  before: 'Was haben Sie bisher gearbeitet?',
  busy: 'Was machen Sie, wenn es sehr viel zu tun gibt?',
  yours: 'Haben Sie noch Fragen an uns?',
}
