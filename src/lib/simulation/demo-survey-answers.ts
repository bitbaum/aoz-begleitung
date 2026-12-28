/**
 * Invented answers to a survey of the demo. In a file of their own, because
 * code that touches answers knows no person (`anonymity-boundary.test.ts`).
 */
import { surveyResponse, type db as appDb } from '@/lib/db'
import { inventAnswers, seededRandom } from '@/lib/housing-ops/simulation'
import type { SurveyQuestion } from '@/lib/surveys/questions'
import { isoDay } from '@/lib/tandem/lifecycle'

const DAY_MS = 24 * 60 * 60 * 1000

export async function writeSurveyAnswers(
  db: Pick<typeof appDb, 'insert'>,
  survey: { id: string; questions: readonly SurveyQuestion[]; openedAt: Date; answers: number },
) {
  const rand = seededRandom(survey.id.length)
  await db
    .insert(surveyResponse)
    .values(
      Array.from({ length: survey.answers }, (_, index) => ({
        id: `${survey.id}-answer-${index}`,
        surveyId: survey.id,
        answers: inventAnswers(survey.questions, rand, 0),
        submittedOn: isoDay(new Date(survey.openedAt.getTime() + (index % 7) * DAY_MS)),
      })),
    )
    .onConflictDoNothing()
}
