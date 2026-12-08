/**
 * A /demo client pressing «Ich habe etwas gefunden» is told it is the demo —
 * not shown the generic "Das hat nicht geklappt", which read as a broken form
 * (dogfooding 2026-12-08). Nothing is saved and nobody is mailed.
 */
import { de } from '@/lib/i18n/dictionaries/de'
import { createTranslator } from '@/lib/i18n'

const findFirst = vi.fn()
const insert = vi.fn()
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: {
    query: { resident: { findFirst: (...a: unknown[]) => findFirst(...a) } },
    insert: (...a: unknown[]) => insert(...a),
    transaction: (...a: unknown[]) => insert(...a),
  },
}))
vi.mock('@/lib/portal-auth', () => ({ getResidentCookie: async () => 'KL-DEMO' }))
const notify = vi.fn()
vi.mock('@/lib/email/service', () => ({ notifyStaff: (...a: unknown[]) => notify(...a) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`)
  },
}))

import { submitFoundListing } from '../board'

describe('«Ich habe etwas gefunden» in the demo', () => {
  it('a simulated client gets the demo message, nothing is saved or mailed', async () => {
    findFirst.mockResolvedValue({ id: 'r-demo', isSimulated: true })
    const form = new FormData()
    form.set('text', 'Velokurier sucht Leute')
    await expect(submitFoundListing(form)).rejects.toThrow(
      'REDIRECT:/portal/opportunities/new?error=demo',
    )
    expect(insert).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })

  it('the demo message exists in every portal language and differs from the generic error', () => {
    expect(de['board.foundErrorDemo']).toMatch(/Demo/)
    for (const locale of ['en', 'fr', 'uk', 'ru', 'ar', 'tr'] as const) {
      const t = createTranslator(locale)
      expect(t('board.foundErrorDemo')).not.toBe(de['board.foundErrorDemo'])
      expect(t('board.foundErrorDemo')).not.toBe(t('opportunities.errorFailed'))
    }
  })
})
