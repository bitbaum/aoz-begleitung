import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { AnswerForm } from '@/components/ui/AnswerForm'
import type { StaffCapabilities } from '@/lib/auth/role-policy'
import { takeGoal } from '@/lib/actions/goals'
import { canWriteCareDomain } from '@/lib/config/care'
import { GOALS } from '@/lib/config/goals'
import { GOAL_LABELS } from '@/lib/constants/labels/goals'
import { goalsOfClient } from '@/lib/goals/queries'
import { createTranslator } from '@/lib/i18n'

/** What the person wants to achieve, on top of their file whoever opens it. */
export async function ResidentGoals({
  residentId,
  viewer,
}: {
  residentId: string
  viewer: StaffCapabilities
}) {
  const goals = await goalsOfClient(residentId)
  if (goals.length === 0) return null
  const t = createTranslator(STAFF_LANGUAGE)
  return (
    <section aria-labelledby="resident-goals">
      <h2 id="resident-goals" className="mb-2 font-semibold text-ui-text">
        {GOAL_LABELS.title}
      </h2>
      <ul className="sheet">
        {goals.map(({ id, goal, helper }) => {
          const { labelKey, icon: Icon, seat } = GOALS[goal]
          return (
            <li key={id} className="sheet-row">
              <Icon className="h-5 w-5 shrink-0 text-action" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ui-text">{t(labelKey)}</span>
                <span className="block text-sm text-ui-muted">
                  {helper ? GOAL_LABELS.helps(helper) : GOAL_LABELS.nobody}
                </span>
              </span>
              {!helper && canWriteCareDomain(viewer, seat) && (
                <AnswerForm action={takeGoal}>
                  <input type="hidden" name="id" value={id} />
                  <button type="submit" className="btn-outline min-h-[44px]">
                    {GOAL_LABELS.take}
                  </button>
                </AnswerForm>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
