import type { ApplicationStageId } from '@/lib/config/opportunities'

const DAY = 86_400_000

/**
 * An application somebody took on, and nothing has happened since.
 *
 * Taking a request on used to remove it from every list, so the longer half of
 * the work (ask the employer, ask how the interview went, ask how the job is
 * going) lived in the coach's memory. The days are working defaults.
 */
const QUIET: Partial<
  Record<ApplicationStageId, { question: string; after: number; until?: number }>
> = {
  INTERESTED: { question: 'Bewerbung noch nicht abgeschickt', after: 5 },
  APPLIED: { question: 'Beworben, noch keine Antwort', after: 10 },
  INTERVIEW: { question: 'Wie war das Gespräch?', after: 5 },
  ACCEPTED: { question: 'Zusage da, noch nicht gestartet', after: 7 },
  // The first weeks are when a job is lost. After them it is simply a job.
  STARTED: { question: 'Gestartet: Wie läuft es?', after: 14, until: 45 },
}

/** The day this application went quiet, and what to ask; null while it is moving. */
export function goneQuiet(
  application: { stage: ApplicationStageId; stageChangedAt: Date },
  now: Date,
): { since: Date; question: string } | null {
  const rule = QUIET[application.stage]
  if (!rule) return null
  const waited = (now.getTime() - application.stageChangedAt.getTime()) / DAY
  if (waited < rule.after || (rule.until !== undefined && waited > rule.until)) return null
  return {
    since: new Date(application.stageChangedAt.getTime() + rule.after * DAY),
    question: rule.question,
  }
}

/** The same rule for a query: which stage changes count as quiet at `now`. */
export function quietSpans(now: Date): { stage: ApplicationStageId; from?: Date; to: Date }[] {
  const daysBefore = (days: number) => new Date(now.getTime() - days * DAY)
  return (Object.entries(QUIET) as [ApplicationStageId, { after: number; until?: number }][]).map(
    ([stage, { after, until }]) => ({
      stage,
      from: until === undefined ? undefined : daysBefore(until),
      to: daysBefore(after),
    }),
  )
}
