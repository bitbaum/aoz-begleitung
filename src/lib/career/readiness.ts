/** What is there and what is still open, read from what a person entered. Pure. */
import type { CareerProfile } from '@/lib/config/career'
import {
  CV_ASKED,
  CV_SEEN,
  INTERVIEW_QUESTIONS,
  questionTopic,
  READINESS_STEPS,
  WORKPLACE_TOPICS,
  workplaceTopic,
  type ReadinessStep,
} from '@/lib/config/readiness'

export interface Preparation {
  topic: string
  doneAt: Date
  note: string | null
  byUserId: string | null
}

export const topicOf = (done: readonly Preparation[], topic: string) =>
  done.find((row) => row.topic === topic)

/** A CV somebody asked the team to look at, and nobody has since. */
export function cvWaits(done: readonly Preparation[]): boolean {
  const asked = topicOf(done, CV_ASKED)
  const seen = topicOf(done, CV_SEEN)
  return Boolean(asked && (!seen || seen.doneAt < asked.doneAt))
}

export function readinessOf(
  profile: CareerProfile,
  done: readonly Preparation[],
): { step: ReadinessStep; done: boolean }[] {
  const facts: Record<ReadinessStep, boolean> = {
    goal: profile.goalTasks.length + profile.goalRoles.length > 0,
    cv: profile.experience.length + profile.education.length > 0,
    german: profile.languages.some(({ code }) => code === 'de'),
    hours: profile.hoursPerWeek !== null,
    cvSeen: Boolean(topicOf(done, CV_SEEN)) && !cvWaits(done),
    interview: INTERVIEW_QUESTIONS.every((id) => topicOf(done, questionTopic(id))),
    workplace: WORKPLACE_TOPICS.every((id) => topicOf(done, workplaceTopic(id))),
  }
  return READINESS_STEPS.map((step) => ({ step, done: facts[step] }))
}

/** What an employer would miss in a CV. Rules, not a judgement of the person. */
export const CV_HINTS = [
  'contact',
  'headline',
  'experience',
  'dates',
  'duties',
  'languages',
  'skills',
] as const
export type CvHint = (typeof CV_HINTS)[number]

export function cvHints(profile: CareerProfile): CvHint[] {
  const jobs = profile.experience
  const missing: Record<CvHint, boolean> = {
    contact: !profile.cvPhone && !profile.cvEmail,
    headline: !profile.headline && !profile.summary,
    experience: jobs.length === 0,
    dates: jobs.some((job) => !job.from || (!job.to && !job.current)),
    duties: jobs.some((job) => !job.description),
    languages: profile.languages.length === 0,
    skills: profile.skills.length === 0,
  }
  return CV_HINTS.filter((hint) => missing[hint])
}

/** The same hints as sentences the coach can send, change or throw away. */
export const CV_HINT_STAFF: Record<CvHint, string> = {
  contact:
    'Bitte tragen Sie eine Telefonnummer oder E-Mail-Adresse ein, damit der Betrieb Sie erreicht.',
  headline: 'Schreiben Sie oben in einem Satz, wer Sie sind und welche Arbeit Sie suchen.',
  experience:
    'Tragen Sie ein, was Sie schon gearbeitet haben. Auch Arbeit in einem anderen Land, im Haushalt oder als Freiwillige*r zählt.',
  dates: 'Bei einer Arbeit fehlt noch, von wann bis wann. Das Jahr genügt.',
  duties: 'Schreiben Sie bei jeder Arbeit in ein bis zwei Sätzen, was Sie gemacht haben.',
  languages: 'Tragen Sie alle Sprachen ein, die Sie sprechen.',
  skills:
    'Ergänzen Sie, was Sie gut können: Maschinen, Programme, Führerausweis, Umgang mit Menschen.',
}

export function preparedCvFeedback(profile: CareerProfile): string {
  const hints = cvHints(profile)
  if (hints.length === 0) return 'Ihr Lebenslauf ist vollständig. Sie können ihn so verwenden.'
  return [
    'Danke, ich habe Ihren Lebenslauf angeschaut. Das macht ihn noch besser:',
    ...hints.map((hint) => `– ${CV_HINT_STAFF[hint]}`),
  ].join('\n')
}
