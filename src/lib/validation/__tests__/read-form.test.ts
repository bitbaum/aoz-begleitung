import { z } from 'zod'
import { readForm } from '../schemas'

const Schema = z.object({ title: z.string({ error: 'Titel fehlt.' }).min(1, 'Titel fehlt.') })

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

describe('readForm', () => {
  it('hands the action its data', () => {
    expect(readForm(Schema, form({ title: 'Wasserhahn tropft' }), 'x')).toEqual({
      data: { title: 'Wasserhahn tropft' },
    })
  })

  it('answers with the field’s own sentence instead of throwing', () => {
    expect(readForm(Schema, form({ title: '' }), 'Das hat nicht geklappt.')).toEqual({
      refused: { success: false, error: 'Titel fehlt.' },
    })
  })
})
