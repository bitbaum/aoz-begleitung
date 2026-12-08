import { composeFreizeitMail, FREIZEIT_MAIL_LIMIT } from '@/lib/notifications/freizeit-digest'
import { suggestForClient } from '@/lib/agenda/suggest'
import { NOTIFICATION_LISTS } from '@/lib/notifications/lists'

vi.mock('@/lib/db', () => ({ db: {} }))

const now = new Date('2026-12-07T06:00:00Z')
const activity = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: `Angebot ${id}`,
  category: 'SPORT',
  cost: 'FREE',
  languages: [] as string[],
  startsAt: null as Date | null,
  ...over,
})

describe('the weekly Freizeit mail', () => {
  it('is a list a client can leave on its own', () => {
    expect(NOTIFICATION_LISTS.freizeit).toBe('freizeit')
  })

  it('sends nothing in a week where nothing fits', () => {
    const none = suggestForClient(
      { interests: ['CULTURE'], languages: [] },
      [activity('paid', { cost: 'PAID' })],
      [],
      now,
      FREIZEIT_MAIL_LIMIT,
    )
    expect(none).toEqual([])
    expect(composeFreizeitMail(none, 'de', 'https://x.test')).toBeNull()
  })

  it('holds at most five offers, each with its reasons', () => {
    const many = Array.from({ length: 8 }, (_, i) => activity(`a${i}`))
    const suggestions = suggestForClient(
      { interests: ['SPORT'], languages: [] },
      many,
      [],
      now,
      FREIZEIT_MAIL_LIMIT,
    )
    const mail = composeFreizeitMail(suggestions, 'de', 'https://x.test')
    expect(mail).not.toBeNull()
    const offers = mail!.blocks.filter(
      (block) => block.type === 'paragraph' && block.text.startsWith('Angebot'),
    )
    expect(offers).toHaveLength(5)
    for (const block of offers) {
      expect(block.type === 'paragraph' && block.text.includes('—')).toBe(true)
    }
  })

  it('is written in the reader language', () => {
    const suggestions = suggestForClient(
      { interests: [], languages: [] },
      [activity('x')],
      [],
      now,
      FREIZEIT_MAIL_LIMIT,
    )
    const de = composeFreizeitMail(suggestions, 'de', 'https://x.test')!
    const uk = composeFreizeitMail(suggestions, 'uk', 'https://x.test')!
    expect(uk.subject).not.toBe(de.subject)
    expect(uk.lang).toBe('uk-UA')
  })
})
