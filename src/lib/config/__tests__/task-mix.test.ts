import { OpportunityInputSchema } from '@/lib/validation/schemas'
import { OPPORTUNITY_FIELDS } from '../ai-forms'
import {
  foldTaskMix,
  readTaskMix,
  TASK_MIX_TASKS,
  taskMixEntries,
  taskMixFieldName,
} from '../task-mix'

describe('task mix', () => {
  it('stores nothing when nothing was stated — not known is not "none"', () => {
    expect(foldTaskMix({})).toBeNull()
    expect(foldTaskMix({ taskMix_FOOD_SERVICE: '' })).toBeNull()
  })

  it('keeps an explicit "not part of the work"', () => {
    expect(foldTaskMix({ taskMix_PERSONAL_CARE: 'NONE' })).toEqual({ PERSONAL_CARE: 'NONE' })
  })

  it('drops values that are not a share', () => {
    expect(foldTaskMix({ taskMix_KITCHEN: 'ALWAYS', taskMix_IT: 'SOME' })).toEqual({ IT: 'SOME' })
  })

  it('reads a stored column defensively', () => {
    expect(readTaskMix(null)).toBeNull()
    expect(readTaskMix('garbage')).toBeNull()
    expect(readTaskMix({ FOOD_SERVICE: 'MOST', NOT_A_TASK: 'MOST' })).toEqual({
      FOOD_SERVICE: 'MOST',
    })
  })

  it('lists the largest share first, so the card reads like the shift', () => {
    const entries = taskMixEntries({
      PERSONAL_CARE: 'NONE',
      COMPANIONSHIP: 'LITTLE',
      FOOD_SERVICE: 'MOST',
    })
    expect(entries.map((entry) => entry.task)).toEqual([
      'FOOD_SERVICE',
      'COMPANIONSHIP',
      'PERSONAL_CARE',
    ])
  })

  it('survives validation: the schema keeps every task field the form posts', () => {
    const parsed = OpportunityInputSchema.parse({
      kind: 'VOLUNTEERING',
      title: 'Begleitung im Altersheim',
      description: 'Gespräche, Spaziergänge',
      organisation: 'Altersheim',
      taskMix_COMPANIONSHIP: 'MOST',
      taskMix_PERSONAL_CARE: 'NONE',
    })
    expect(foldTaskMix(parsed)).toEqual({ COMPANIONSHIP: 'MOST', PERSONAL_CARE: 'NONE' })
  })

  it('gives the AI assistant one field per task, under the name the form posts', () => {
    const names = OPPORTUNITY_FIELDS.map((field) => field.name)
    for (const task of TASK_MIX_TASKS) expect(names).toContain(taskMixFieldName(task))
  })
})
