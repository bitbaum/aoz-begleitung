/** S3 — an inspection visit, mailed to the household in each resident's language. */
const household = vi.fn()
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: {
    select: () => ({
      from: () => ({ innerJoin: () => ({ where: () => household() }) }),
    }),
  },
}))
const deliver = vi.fn()
vi.mock('../deliver', () => ({ deliverPersonal: (...a: unknown[]) => deliver(...a) }))

import {
  inspectionNoticeContent,
  inspectionNoticePeriodKey,
  sendInspectionNotices,
  type InspectionVisit,
} from '../inspection-notice'
import { REMINDER_LOCALES } from '../expiry-reminders'
import { createTranslator, LOCALES } from '@/lib/i18n'

const VISIT: InspectionVisit = {
  id: 'insp1',
  kind: 'PERIODIC_FIRE_SAFETY',
  // 09:00–11:00 Zurich (CET, UTC+1)
  from: new Date('2026-12-14T08:00:00Z'),
  until: new Date('2026-12-14T10:00:00Z'),
  inspectorName: 'Petra Muster',
}

const REAL = { languages: null, isSimulated: false, isPlaceholder: false }

beforeEach(() => {
  vi.clearAllMocks()
  process.env.NEXT_PUBLIC_APP_URL = 'https://aoz.example.test'
  deliver.mockResolvedValue('sent')
})

describe('inspectionNoticeContent', () => {
  it.each(REMINDER_LOCALES)('%s: says who, when (Zurich time) and why, all translated', (loc) => {
    const words = inspectionNoticeContent(VISIT, loc)
    for (const text of [words.subject, words.preheader, words.action, words.reason]) {
      expect(text).not.toMatch(/^notify\./)
    }
    expect(words.unsubscribe).not.toMatch(/^notify\./)
    const [when, who, why] = words.facts
    expect(who.value).toBe('Petra Muster')
    expect(why.value).not.toMatch(/^housing\./)
    // The local hour, not the UTC one.
    expect(when.value).toMatch(/9|٩/)
    expect(when.value).not.toMatch(/\b08[:.]00\b/)
  })

  it('reads differently in each language', () => {
    const subjects = REMINDER_LOCALES.map((loc) => inspectionNoticeContent(VISIT, loc).subject)
    expect(new Set(subjects).size).toBe(REMINDER_LOCALES.length)
  })

  it('German: the kind label and formal register', () => {
    const words = inspectionNoticeContent(VISIT, 'de')
    expect(words.facts[2].value).toBe('Kontrolle des Brandschutzes')
    expect(words.facts[0].value).toContain('09:00')
    expect(words.facts[0].value).toContain('11:00')
    expect(words.subject).toContain('Ihrer')
  })

  it('an unnamed inspector reads as a professional, as on the portal card', () => {
    const words = inspectionNoticeContent({ ...VISIT, inspectorName: null }, 'en')
    expect(words.facts[1].value).toBe(createTranslator('en')('housing.inspection.whoUnknown'))
  })

  it('right-to-left for Arabic', () => {
    expect(inspectionNoticeContent(VISIT, 'ar').dir).toBe('rtl')
  })
})

describe('inspectionNoticePeriodKey', () => {
  it('a rescheduled visit is a new notice; the same window is not', () => {
    const key = inspectionNoticePeriodKey(VISIT)
    expect(inspectionNoticePeriodKey({ ...VISIT })).toBe(key)
    expect(
      inspectionNoticePeriodKey({ ...VISIT, from: new Date('2026-12-15T08:00:00Z') }),
    ).not.toBe(key)
    expect(
      inspectionNoticePeriodKey({ ...VISIT, until: new Date('2026-12-14T11:00:00Z') }),
    ).not.toBe(key)
    expect(key).toContain('insp1')
  })
})

describe('sendInspectionNotices', () => {
  it('mails each real resident of the unit, in their own language, on the inspection list', async () => {
    household.mockResolvedValue([
      { id: 'r1', ...REAL, languages: ['Ukrainisch', 'Deutsch'] },
      { id: 'r2', ...REAL, languages: ['ar'] },
    ])
    expect(await sendInspectionNotices({ isSimulated: false }, 'u1', VISIT)).toEqual({ sent: 2 })
    expect(deliver).toHaveBeenCalledTimes(2)
    const [first, second] = deliver.mock.calls.map((call) => call[0])
    expect(first.subscriber).toEqual({ kind: 'resident', id: 'r1' })
    expect(first.list).toBe('inspection')
    expect(first.periodKey).toBe(inspectionNoticePeriodKey(VISIT))
    expect(first.content.lang).toBe(LOCALES.uk.intlTag)
    expect(first.subject).toBe(inspectionNoticeContent(VISIT, 'uk').subject)
    expect(second.subject).toBe(inspectionNoticeContent(VISIT, 'ar').subject)
    expect(second.content.dir).toBe('rtl')
    expect(first.content.blocks.at(-1)).toMatchObject({
      type: 'button',
      url: 'https://aoz.example.test/portal',
    })
  })

  it('skips simulated and placeholder residents', async () => {
    household.mockResolvedValue([
      { id: 'sim', ...REAL, isSimulated: true },
      { id: 'ph', ...REAL, isPlaceholder: true },
      { id: 'r1', ...REAL },
    ])
    await sendInspectionNotices({ isSimulated: false }, 'u1', VISIT)
    expect(deliver.mock.calls.map((call) => call[0].subscriber.id)).toEqual(['r1'])
  })

  it('a /demo persona books without mailing anyone', async () => {
    household.mockResolvedValue([{ id: 'r1', ...REAL }])
    expect(await sendInspectionNotices({ isSimulated: true }, 'u1', VISIT)).toEqual({})
    expect(household).not.toHaveBeenCalled()
    expect(deliver).not.toHaveBeenCalled()
  })

  it('counts what deliverPersonal decided (opt-out, no confirmed address)', async () => {
    household.mockResolvedValue([
      { id: 'r1', ...REAL },
      { id: 'r2', ...REAL },
      { id: 'r3', ...REAL },
    ])
    deliver
      .mockResolvedValueOnce('opted_out')
      .mockResolvedValueOnce('no_address')
      .mockResolvedValueOnce('sent')
    expect(await sendInspectionNotices({ isSimulated: false }, 'u1', VISIT)).toEqual({
      opted_out: 1,
      no_address: 1,
      sent: 1,
    })
  })

  it('one failing mail does not stop the others, and nothing throws', async () => {
    household.mockResolvedValue([
      { id: 'r1', ...REAL },
      { id: 'r2', ...REAL },
    ])
    deliver.mockRejectedValueOnce(new Error('smtp down')).mockResolvedValueOnce('sent')
    expect(await sendInspectionNotices({ isSimulated: false }, 'u1', VISIT)).toEqual({
      failed: 1,
      sent: 1,
    })
  })
})
