import { describe, expect, it } from 'vitest'
import { inspectionAssignedMail, inspectorClaimMail } from '../mail'
import { formatWindow } from '../format'

describe('housing-ops mail', () => {
  const from = new Date('2026-12-10T08:00:00Z')
  const until = new Date('2026-12-10T10:00:00Z')

  it('shows a same-day window once, in Zurich time, in words', () => {
    expect(formatWindow(from, until)).toBe('Do., 10. Dez. 2026, 09:00–11:00 Uhr')
  })

  it('reads in the reader’s language, Gregorian everywhere', () => {
    expect(formatWindow(from, until, 'tr')).toBe('10 Ara 2026 Per 09:00–11:00')
    expect(formatWindow(from, until, 'fa')).toContain('۲۰۲۶')
    // ICU puts thin spaces around the range dash; read them as spaces.
    const twoDays = formatWindow(from, new Date('2026-12-11T15:00:00Z'), 'de-CH')
    expect(twoDays.replace(/\s/g, ' ')).toBe(
      'Do., 10. Dez. 2026, 09:00 – Fr., 11. Dez. 2026, 16:00',
    )
  })

  it('tells the inspector where, when and links the checklist — no resident names', () => {
    const mail = inspectionAssignedMail({
      inspectionId: 'insp123',
      kindLabel: 'Abnahme nach Auszug',
      address: 'Musterweg 1',
      unitCode: 'ZH-1',
      spotLabel: 'Zimmer 2',
      from,
      until,
      rescheduled: false,
    })
    expect(mail.subject).toContain('Abnahme nach Auszug')
    expect(mail.text).toContain('Musterweg 1 (ZH-1, Zimmer 2)')
    expect(mail.html).toContain('/inspections/insp123')
  })

  it('escapes what an administrator typed', () => {
    const mail = inspectorClaimMail({
      name: '<b>Eva</b>',
      claimUrl: 'https://example.test/claim?token=abc',
      invitedByName: 'Team',
      expiresAt: until,
    })
    expect(mail.html).not.toContain('<b>Eva</b>')
    expect(mail.html).toContain('/claim?token=abc')
  })
})
