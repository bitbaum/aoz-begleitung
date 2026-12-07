import { describe, expect, it } from 'vitest'
import { inspectionAssignedMail, inspectorClaimMail } from '../mail'
import { formatWindow } from '../format'

describe('housing-ops mail', () => {
  const from = new Date('2026-12-10T08:00:00Z')
  const until = new Date('2026-12-10T10:00:00Z')

  it('shows a same-day window once, in Zurich time', () => {
    expect(formatWindow(from, until)).toMatch(/09:00 – 11:00$/)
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
