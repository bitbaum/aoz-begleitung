import { OpportunityInputSchema } from '@/lib/validation/schemas'
import { OPPORTUNITY_FIELDS } from '../ai-forms'
import {
  foldTaskMix,
  LEGACY_TASK_SHARES,
  readTaskMix,
  TASK_MIX_TASKS,
  TASK_SHARES,
  taskMixEntries,
  taskMixFieldName,
} from '../task-mix'

describe('task mix', () => {
  it('stores nothing when nothing was stated — not known is not "not included"', () => {
    expect(foldTaskMix({})).toBeNull()
    expect(foldTaskMix({ taskMix_FOOD_SERVICE: '' })).toBeNull()
  })

  it('keeps an explicit "not part of the work"', () => {
    expect(foldTaskMix({ taskMix_PERSONAL_CARE: 'NOT_INCLUDED' })).toEqual({
      PERSONAL_CARE: 'NOT_INCLUDED',
    })
  })

  it('drops values that are not one of the three words', () => {
    expect(foldTaskMix({ taskMix_KITCHEN: 'ALWAYS', taskMix_IT: 'ALSO' })).toEqual({ IT: 'ALSO' })
  })

  it('is three words, not shares — MAIN / ALSO / NOT_INCLUDED', () => {
    expect(TASK_SHARES).toEqual(['MAIN', 'ALSO', 'NOT_INCLUDED'])
  })

  it('reads a stored column defensively', () => {
    expect(readTaskMix(null)).toBeNull()
    expect(readTaskMix('garbage')).toBeNull()
    expect(readTaskMix({ FOOD_SERVICE: 'MAIN', NOT_A_TASK: 'MAIN' })).toEqual({
      FOOD_SERVICE: 'MAIN',
    })
  })

  it('maps the four legacy shares stored before 2026-12-07 onto the three words', () => {
    expect(
      readTaskMix({
        FOOD_SERVICE: 'MOST',
        KITCHEN: 'SOME',
        CLEANING: 'LITTLE',
        PERSONAL_CARE: 'NONE',
      }),
    ).toEqual({
      FOOD_SERVICE: 'MAIN',
      KITCHEN: 'ALSO',
      CLEANING: 'ALSO',
      PERSONAL_CARE: 'NOT_INCLUDED',
    })
    // Every legacy value lands on a current one.
    for (const target of Object.values(LEGACY_TASK_SHARES)) expect(TASK_SHARES).toContain(target)
  })

  it('lists the main task first, so the card reads like the shift', () => {
    const entries = taskMixEntries({
      PERSONAL_CARE: 'NOT_INCLUDED',
      COMPANIONSHIP: 'ALSO',
      FOOD_SERVICE: 'MAIN',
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
      taskMix_COMPANIONSHIP: 'MAIN',
      taskMix_PERSONAL_CARE: 'NOT_INCLUDED',
    })
    expect(foldTaskMix(parsed)).toEqual({ COMPANIONSHIP: 'MAIN', PERSONAL_CARE: 'NOT_INCLUDED' })
  })

  it('gives the AI assistant one field per task, under the name the form posts', () => {
    const names = OPPORTUNITY_FIELDS.map((field) => field.name)
    for (const task of TASK_MIX_TASKS) expect(names).toContain(taskMixFieldName(task))
  })

  it('tells the AI assistant the three words, not the old shares', () => {
    const field = OPPORTUNITY_FIELDS.find((f) => f.name === taskMixFieldName('KITCHEN'))!
    expect(field.options?.map((option) => option.value)).toEqual([...TASK_SHARES])
    expect(field.hint).toMatch(/MAIN/)
    expect(field.hint).not.toMatch(/\bMOST\b|\bLITTLE\b/)
  })
})
