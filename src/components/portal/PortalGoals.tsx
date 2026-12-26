import { AnswerForm } from '@/components/ui/AnswerForm'
import { SheetLink } from '@/components/ui/Sheet'
import { saveMyGoals } from '@/lib/actions/goals'
import { GOALS, GOAL_IDS, type GoalId } from '@/lib/config/goals'
import { nextStep } from '@/lib/goals/next-step'
import { goalFacts, goalsOfClient } from '@/lib/goals/queries'
import type { Translator } from '@/lib/i18n'

/**
 * «Was möchten Sie erreichen?»: the client's own goals, each with the one step
 * that is possible now and, once somebody took it on, who helps.
 */
export async function PortalGoals({
  residentId,
  now,
  t,
}: {
  residentId: string
  now: Date
  t: Translator
}) {
  const goals = await goalsOfClient(residentId)
  if (goals.length === 0) {
    return (
      <section id="goals" className="card scroll-mt-24" aria-labelledby="goals-title">
        <h2 id="goals-title" className="text-lg font-semibold text-ui-text">
          {t('goals.ask')}
        </h2>
        <p className="mb-4 mt-1 text-sm text-ui-muted">{t('goals.askHint')}</p>
        <GoalChoice t={t} chosen={[]} />
      </section>
    )
  }

  const facts = await goalFacts(residentId, now)
  return (
    <section id="goals" className="scroll-mt-24" aria-labelledby="goals-title">
      <h2 id="goals-title" className="mb-3 text-lg font-semibold text-ui-text">
        {t('goals.title')}
      </h2>
      <div className="sheet">
        {goals.map(({ id, goal, helper }) => {
          const { labelKey, icon: Icon } = GOALS[goal]
          const step = nextStep(goal, facts)
          return (
            <SheetLink
              key={id}
              href={step.href}
              leading={
                <span className="icon-container shrink-0" aria-hidden="true">
                  <Icon className="h-5 w-5" />
                </span>
              }
              title={t(labelKey)}
              detail={t(step.textKey)}
              trailing={
                helper ? (
                  <span className="chip chip-neutral">
                    {t('goals.helps').replace('{name}', helper)}
                  </span>
                ) : undefined
              }
            />
          )
        })}
        <details>
          <summary className="btn-ghost m-1 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            {t('goals.change')}
          </summary>
          <div className="px-4 pb-4 pt-1">
            <GoalChoice t={t} chosen={goals.map(({ goal }) => goal)} />
          </div>
        </details>
      </div>
    </section>
  )
}

function GoalChoice({ t, chosen }: { t: Translator; chosen: readonly GoalId[] }) {
  return (
    <AnswerForm action={saveMyGoals} failed={t('error.generic')} className="space-y-4">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t('goals.ask')}</legend>
        {GOAL_IDS.map((id) => {
          return (
            <label key={id} className="chip chip-neutral min-h-[44px] cursor-pointer gap-2 px-3">
              <input type="checkbox" name="goal" value={id} defaultChecked={chosen.includes(id)} />
              {t(GOALS[id].labelKey)}
            </label>
          )
        })}
      </fieldset>
      <button type="submit" className="btn-primary min-h-[44px]">
        {t('goals.save')}
      </button>
    </AnswerForm>
  )
}
