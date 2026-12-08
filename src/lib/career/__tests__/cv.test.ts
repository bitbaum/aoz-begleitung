import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { CareerProfileInputSchema } from '@/lib/config/career'
import { buildCvModel, cvFileName, cvTextOutsidePdfFont, formatYearMonth } from '../cv-model'
import { renderCvDocx } from '../cv-docx'
import { renderCvPdf } from '../cv-pdf'
import { docxText } from '../cv-text'
import { fitWithin, imageSize } from '../image-size'

const profile = (input: Record<string, unknown>) => CareerProfileInputSchema.parse(input)

describe('the CV model', () => {
  it('omits every empty section — nothing is invented', () => {
    const model = buildCvModel({
      profile: profile({ headline: 'Koch' }),
      language: 'de',
      fallbackName: 'Amina',
      hasPhoto: true,
    })
    expect(model.sections).toEqual([])
    expect(model.contact).toEqual([])
    expect(model.photo).toBe(false) // not chosen
  })

  it('has only the sections the client filled in, in CV order', () => {
    const model = buildCvModel({
      profile: profile({
        summary: 'Erfahrener Koch.',
        languages: [{ code: 'ar', level: 'NATIVE' }],
        experience: [{ role: 'Koch', organisation: 'Bistro', from: '2019-03', current: true }],
      }),
      language: 'de',
      fallbackName: null,
      hasPhoto: false,
    })
    expect(model.sections.map((s) => s.id)).toEqual(['profile', 'experience', 'languages'])
    expect(model.sections[1].entries?.[0]).toMatchObject({
      title: 'Koch',
      subtitle: 'Bistro',
      period: '03.2019 – heute',
    })
    expect(model.sections[2].rows?.[0]).toEqual({ label: 'Arabisch', value: 'Muttersprache' })
  })

  it('labels follow the CV language, not the reader', () => {
    const model = buildCvModel({
      profile: profile({ education: [{ what: 'BSc', completed: true, recognisedInCh: 'NO' }] }),
      language: 'en',
      fallbackName: null,
      hasPhoto: false,
    })
    expect(model.documentTitle).toBe('Curriculum vitae')
    expect(model.sections[0].entries?.[0].note).toBe('completed · not recognised in Switzerland')
  })

  it('uses the CV name, else the display name, never a code', () => {
    const base = { language: 'de' as const, hasPhoto: false }
    expect(
      buildCvModel({ ...base, profile: profile({ cvName: 'A. K.' }), fallbackName: 'Amina' }).name,
    ).toBe('A. K.')
    expect(buildCvModel({ ...base, profile: profile({}), fallbackName: 'Amina' }).name).toBe(
      'Amina',
    )
    expect(buildCvModel({ ...base, profile: profile({}), fallbackName: null }).name).toBe(
      'Lebenslauf',
    )
  })

  it('puts the photo on only when chosen AND present', () => {
    const p = profile({ cvIncludePhoto: true })
    expect(
      buildCvModel({ profile: p, language: 'de', fallbackName: null, hasPhoto: true }).photo,
    ).toBe(true)
    expect(
      buildCvModel({ profile: p, language: 'de', fallbackName: null, hasPhoto: false }).photo,
    ).toBe(false)
  })

  it('knows when the PDF font cannot draw an entry', () => {
    const latin = buildCvModel({
      profile: profile({ headline: 'Électricien – Zürich' }),
      language: 'fr',
      fallbackName: null,
      hasPhoto: false,
    })
    const cyrillic = buildCvModel({
      profile: profile({ headline: 'Електрик' }),
      language: 'de',
      fallbackName: null,
      hasPhoto: false,
    })
    expect(cvTextOutsidePdfFont(latin)).toBe(false)
    expect(cvTextOutsidePdfFont(cyrillic)).toBe(true)
  })

  it('warns exactly for what Helvetica (WinAnsi) cannot draw', () => {
    const warns = (headline: string) =>
      cvTextOutsidePdfFont(
        buildCvModel({
          profile: profile({ headline }),
          language: 'de',
          fallbackName: null,
          hasPhoto: false,
        }),
      )
    // WinAnsi carries these beyond Latin-1 — no warning.
    expect(warns('Žana Šebek „Œuvre“ – 5 € ™')).toBe(false)
    // Turkish, Polish, Croatian ć, Greek, Arabic, Tigrinya — dropped by the font.
    for (const text of ['Zeynep Şahin', 'Łukasz', 'Marić', 'Ελένη', 'أحمد', 'ሰላም']) {
      expect(warns(text), text).toBe(true)
    }
  })

  it('formats dates in the CV language and makes a safe file name', () => {
    expect(formatYearMonth('2019', 'en')).toBe('2019')
    expect(formatYearMonth('2019-03', 'de')).toBe('03.2019')
    const model = buildCvModel({
      profile: profile({ cvName: 'Zoë Müller/x' }),
      language: 'de',
      fallbackName: null,
      hasPhoto: false,
    })
    expect(cvFileName(model, 'pdf')).toBe('Lebenslauf-Zoe-Muller-x.pdf')
  })
})

describe('the rendered files', () => {
  const model = buildCvModel({
    profile: profile({
      headline: 'Elektriker',
      skills: ['Schaltpläne'],
      experience: [{ role: 'Elektriker', organisation: 'Werkstatt Süd' }],
    }),
    language: 'de',
    fallbackName: 'Amina',
    hasPhoto: false,
  })

  it('renders a PDF', async () => {
    const bytes = await renderCvPdf(model, null)
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  })

  it('draws the WinAnsi letters the warning lets through', async () => {
    const { extractText, getDocumentProxy } = await import('unpdf')
    const bytes = await renderCvPdf(
      buildCvModel({
        profile: profile({ cvName: 'Žana Šebek', headline: 'Œuvre – 5 €' }),
        language: 'de',
        fallbackName: null,
        hasPhoto: false,
      }),
      null,
    )
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), {
      mergePages: true,
    })
    expect(text).toContain('Žana Šebek')
    expect(text).toContain('Œuvre – 5 €')
  })

  it('renders a Word file that contains the profile and nothing else', async () => {
    const bytes = await renderCvDocx(model, null)
    const text = docxText(new Uint8Array(bytes))
    expect(text).toContain('Amina')
    expect(text).toContain('Werkstatt Süd')
    expect(text).toContain('BERUFSERFAHRUNG')
    expect(text).not.toContain('AUSBILDUNG') // no education entered
    expect(Object.keys(unzipSync(new Uint8Array(bytes)))).toContain('word/document.xml')
    expect(strFromU8(unzipSync(new Uint8Array(bytes))['word/document.xml'])).toContain('Elektriker')
  })
})

describe('image size', () => {
  it('reads a PNG header and keeps proportions', () => {
    const png = new Uint8Array(24)
    png.set([0x89, 0x50, 0x4e, 0x47], 0)
    new DataView(png.buffer).setUint32(16, 400)
    new DataView(png.buffer).setUint32(20, 200)
    expect(imageSize(png)).toEqual({ width: 400, height: 200 })
    expect(fitWithin({ width: 400, height: 200 }, 110)).toEqual({ width: 110, height: 55 })
    expect(fitWithin(null, 110)).toEqual({ width: 110, height: 110 })
  })

  it('reads a JPEG start-of-frame', () => {
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c,
      0x01, 0x90, 0x03,
    ])
    expect(imageSize(jpeg)).toEqual({ width: 400, height: 300 })
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull()
  })
})
