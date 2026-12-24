import { PRESENTATIONS, presentationOf, presentationsFor } from '../presentations'

const sections = PRESENTATIONS.flatMap((p) => p.sections.map((s) => ({ ...s, of: p.id })))

describe('the presentations', () => {
  it('are found by their id, and nothing else is', () => {
    for (const presentation of PRESENTATIONS)
      expect(presentationOf(presentation.id)).toBe(presentation)
    expect(presentationOf('gibt-es-nicht')).toBeNull()
  })

  it('say something in every section', () => {
    for (const section of sections)
      expect({
        section: `${section.of}/${section.id}`,
        says: Boolean(section.text || section.points?.length || section.show),
      }).toEqual({ section: `${section.of}/${section.id}`, says: true })
  })

  it('claim no measured result', () => {
    // Targets are drawn by `show: 'targets'`, labelled as goals. Prose with a
    // percentage would be a result nobody has measured.
    expect(JSON.stringify(PRESENTATIONS)).not.toMatch(/\d\s?%|CHF|Franken/)
  })

  it('the demo never shows a customer what is written for investors', () => {
    const shown = presentationsFor({ isSimulated: true }).map((p) => p.id)
    expect(shown).toEqual(['leitung', 'team', 'datenschutz'])
    expect(presentationsFor({ isSimulated: false })).toHaveLength(PRESENTATIONS.length)
  })
})
