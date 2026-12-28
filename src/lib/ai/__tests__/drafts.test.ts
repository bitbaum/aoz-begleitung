import { beforeEach, describe, expect, it, vi } from 'vitest'

const { completeText, env } = vi.hoisted(() => ({
  completeText: vi.fn(),
  env: { AI_CLIENT_TEXTS: undefined as string | undefined },
}))
vi.mock('@/lib/ai/provider', () => ({ completeText, hasAIProvider: () => true }))
vi.mock('@/lib/env', () => ({ env }))

import { maskNames, mayUseAiOnDrafts, rewriteDraft } from '../drafts'

const coach = { role: 'JOBCOACH' as const, scope: 'OWN_DOMAIN' as const, isSystemAdmin: false }

describe('AI on drafts', () => {
  beforeEach(() => {
    env.AI_CLIENT_TEXTS = undefined
    completeText.mockReset()
  })

  it('is off for real people until the operator switches it on', async () => {
    expect(await mayUseAiOnDrafts({ ...coach, isSimulated: false })).toBe(false)
    expect(await mayUseAiOnDrafts({ ...coach, isSimulated: true })).toBe(true)
    env.AI_CLIENT_TEXTS = 'on'
    expect(await mayUseAiOnDrafts({ ...coach, isSimulated: false })).toBe(true)
  })

  it('takes names out and puts back exactly what was there', () => {
    const names = maskNames({ PERSON: 'Ana Berg', TEAM: 'Franziska Muster', NOBODY: '' })
    const text = 'Guten Tag Ana Berg, Ana. Die Analyse kommt von Franziska.'
    const hidden = names.hide(text)
    expect(hidden).not.toMatch(/\bAna\b|Berg|Franziska/)
    expect(hidden).toContain('Analyse')
    expect(names.show(hidden)).toBe(text)
  })

  it('sends no name, address or number, and returns the text with the names', async () => {
    completeText.mockResolvedValue(
      'Gerne: {"text":"Guten Tag [PERSON]","translation":"Hello [PERSON]"}',
    )
    const answer = await rewriteDraft({
      wish: 'answer',
      draft: '',
      asked: ['Ich bin Ana Berg, ana@berg.example, 079 123 45 67. Wann?'],
      names: { PERSON: 'Ana Berg', TEAM: 'Franziska Muster' },
      language: 'English',
    })
    expect(JSON.stringify(completeText.mock.calls)).not.toMatch(
      /Ana|berg\.example|123 45 67|Franziska/,
    )
    expect(answer).toEqual({ text: 'Guten Tag Ana Berg', translation: 'Hello Ana Berg' })
  })
})
