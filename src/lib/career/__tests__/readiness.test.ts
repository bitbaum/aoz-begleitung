import { CareerProfileInputSchema } from '@/lib/config/career'
import { CV_ASKED, CV_SEEN, INTERVIEW_QUESTIONS, questionTopic } from '@/lib/config/readiness'
import { cvHints, cvWaits, preparedCvFeedback, readinessOf } from '../readiness'

const profile = (over = {}) => CareerProfileInputSchema.parse(over)
const row = (topic: string, day = 1) => ({
  topic,
  doneAt: new Date(2026, 11, day),
  note: null,
  byUserId: null,
})
const full = profile({
  headline: 'Köchin',
  goalTasks: ['KITCHEN'],
  hoursPerWeek: 30,
  languages: [{ code: 'de', level: 'A2' }],
  skills: ['Backen'],
  cvPhone: '1',
  experience: [{ role: 'Köchin', from: '2015', to: '2020', description: 'Gekocht' }],
})

it('an empty profile has everything open, a full one what is only learnt by doing', () => {
  expect(readinessOf(profile(), []).every(({ done }) => !done)).toBe(true)
  const open = readinessOf(full, []).filter(({ done }) => !done)
  expect(open.map(({ step }) => step)).toEqual(['cvSeen', 'interview', 'workplace'])
})

it('every question practised, not one, is practised', () => {
  const some = [row(questionTopic('about'))]
  const all = INTERVIEW_QUESTIONS.map((id) => row(questionTopic(id)))
  const practised = (done: typeof some) =>
    readinessOf(full, done).find(({ step }) => step === 'interview')?.done
  expect([practised(some), practised(all)]).toEqual([false, true])
})

it('a CV waits from the moment somebody asks until somebody answers, again and again', () => {
  expect(cvWaits([])).toBe(false)
  expect(cvWaits([row(CV_ASKED, 2)])).toBe(true)
  expect(cvWaits([row(CV_ASKED, 2), row(CV_SEEN, 3)])).toBe(false)
  expect(cvWaits([row(CV_ASKED, 4), row(CV_SEEN, 3)])).toBe(true)
})

it('writes the answer from what is missing, and has nothing to add to a full CV', () => {
  expect(cvHints(full)).toEqual([])
  expect(preparedCvFeedback(full)).toContain('vollständig')
  const gap = profile({ ...full, cvPhone: null, experience: [{ role: 'Koch', from: '2015' }] })
  expect(cvHints(gap)).toEqual(['contact', 'dates', 'duties'])
  expect(preparedCvFeedback(gap).split('\n')).toHaveLength(4)
})
