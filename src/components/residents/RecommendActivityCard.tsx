import { AnswerForm } from '@/components/ui/AnswerForm'
import { asc, desc, eq } from 'drizzle-orm'
import { activityInterest, activityRecommendation, db } from '@/lib/db'
import { listActivities } from '@/lib/data/activities'
import { recommendActivity, withdrawRecommendation } from '@/lib/actions/activity-recommendations'

/** What the client pressed on it in their agenda. */
const ANSWER_LABELS: Record<string, string> = {
  GOING: 'Kommt',
  INTERESTED: 'Hat Interesse',
}

/**
 * «Aktivität empfehlen»: point this client to one published activity. The
 * client sees it in their agenda as «Empfohlen von <Name>», and the weekly
 * Freizeit mail puts it first. The page this sits on has already checked the
 * client is in the viewer's world; the action checks again.
 */
export async function RecommendActivityCard({ residentId }: { residentId: string }) {
  const [activities, current, answers] = await Promise.all([
    listActivities({ publishedOnly: true, activeOn: new Date() }),
    db.query.activityRecommendation.findMany({
      where: eq(activityRecommendation.residentId, residentId),
      columns: { activityId: true, createdAt: true },
      with: {
        activity: { columns: { title: true } },
        recommendedBy: { columns: { name: true } },
      },
      orderBy: [desc(activityRecommendation.createdAt), asc(activityRecommendation.activityId)],
    }),
    db.query.activityInterest.findMany({
      where: eq(activityInterest.residentId, residentId),
      columns: { activityId: true, status: true },
    }),
  ])
  // Only read for what was recommended; the rest of their evenings is theirs.
  const answerTo = new Map(answers.map((row) => [row.activityId, row.status]))
  const taken = new Set(current.map((row) => row.activityId))
  const open = activities.filter((activity) => !taken.has(activity.id))

  return (
    <section className="card space-y-3" aria-labelledby="recommend-activity">
      <h2 id="recommend-activity" className="font-semibold text-ui-text">
        Aktivität empfehlen
      </h2>
      <p className="text-sm text-ui-muted">
        Die Person sieht die Empfehlung in ihrer Agenda als «Empfohlen von …» — mit Ihrem Namen.
      </p>

      {current.length > 0 ? (
        <ul className="divide-y divide-ui-border">
          {current.map((row) => (
            <li
              key={row.activityId}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <span className="text-sm text-ui-text">
                {row.activity?.title}
                <span className="text-ui-muted">
                  {' '}
                  · {row.recommendedBy?.name ?? '—'} ·{' '}
                  {ANSWER_LABELS[answerTo.get(row.activityId) ?? ''] ?? 'Noch keine Antwort'}
                </span>
              </span>
              <AnswerForm action={withdrawRecommendation}>
                <input type="hidden" name="residentId" value={residentId} />
                <input type="hidden" name="activityId" value={row.activityId} />
                <button type="submit" className="btn-ghost min-h-[44px] text-sm">
                  Zurücknehmen
                </button>
              </AnswerForm>
            </li>
          ))}
        </ul>
      ) : null}

      {open.length === 0 ? (
        <p className="text-sm text-ui-muted">Keine weiteren veröffentlichten Aktivitäten.</p>
      ) : (
        <AnswerForm action={recommendActivity} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="residentId" value={residentId} />
          <label className="block min-w-[14rem] flex-1">
            <span className="block text-xs font-medium text-ui-text">Aktivität</span>
            <select name="activityId" required defaultValue="" className="input w-full">
              <option value="" disabled>
                Aktivität wählen
              </option>
              {open.map((activity) => (
                <option key={activity.id} value={activity.id}>
                  {activity.title}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn-primary min-h-[44px]">
            Empfehlen
          </button>
        </AnswerForm>
      )}
    </section>
  )
}
