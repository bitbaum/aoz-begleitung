import { readFileSync } from 'fs'
import { isDigestDay, isoWeekKey } from '../lists'
import { readUnsubscribeToken, unsubscribeToken } from '../unsubscribe'
import { usableAddress } from '../recipients'
import { composeDigest, DIGEST_SECTIONS, type DigestReader } from '../digest'
import { dueReminders, reminderContent, reminderLocale } from '../expiry-reminders'
import type { ExpiringFact } from '@/lib/client-facts/renewals'

const ENV = { BETTER_AUTH_SECRET: 'synthetic'.padEnd(40, '-') }

describe('the weekly digest rides on the daily cron', () => {
  it('goes out on Mondays (UTC) only', () => {
    expect(isDigestDay(new Date('2026-12-07T08:00:00Z'))).toBe(true) // Monday
    expect(isDigestDay(new Date('2026-12-08T08:00:00Z'))).toBe(false)
  })

  it('one ISO week key per week, so a rerun never sends twice', () => {
    expect(isoWeekKey(new Date('2026-12-07T08:00:00Z'))).toBe('2026-W50')
    expect(isoWeekKey(new Date('2026-12-13T23:59:00Z'))).toBe('2026-W50')
    expect(isoWeekKey(new Date('2027-01-01T08:00:00Z'))).toBe('2026-W53')
  })

  it('the cron route calls both and keeps notifyStaff as the fallback', () => {
    const route = readFileSync('src/app/api/cron/notifications/route.ts', 'utf8')
    expect(route).toMatch(/sendExpiryReminders\(now\)/)
    expect(route).toMatch(
      /if \(isDigestDay\(now\)\) results\.digests = await sendWeeklyDigests\(now\)/,
    )
    expect(route).toMatch(/notifyStaff\(/)
  })
})

describe('who may receive personal mail', () => {
  it('only a confirmed, deliverable address of a real person', () => {
    expect(usableAddress('Lea@Example.ch', true, false)).toBe('lea@example.ch')
    expect(usableAddress('lea@example.ch', false, false)).toBeNull()
    expect(usableAddress('aoz-staff-x@identity.invalid', true, false)).toBeNull()
    expect(usableAddress(null, true, false)).toBeNull()
  })

  it('simulated people never receive email', () => {
    expect(usableAddress('lea@example.ch', true, true)).toBeNull()
  })
})

describe('unsubscribe links', () => {
  it('name the identity and list, never an address, and round-trip', () => {
    const token = unsubscribeToken({ kind: 'resident', id: 'r1' }, 'expiry', ENV)!
    expect(token).not.toContain('@')
    expect(readUnsubscribeToken(token, ENV)).toEqual({
      subscriber: { kind: 'resident', id: 'r1' },
      list: 'expiry',
    })
  })

  it('refuse a forged token and one from another secret', () => {
    const token = unsubscribeToken({ kind: 'staff', id: 's1' }, 'digest', ENV)!
    expect(readUnsubscribeToken(`${token}x`, ENV)).toBeNull()
    expect(
      readUnsubscribeToken(token, { BETTER_AUTH_SECRET: 'another'.padEnd(40, '-') }),
    ).toBeNull()
  })

  it('no secret, no token (and so no mail)', () => {
    expect(unsubscribeToken({ kind: 'staff', id: 's1' }, 'digest', {})).toBeNull()
  })
})

describe('the digest says counts, never facts', () => {
  const reader = { name: 'Marco Huber', role: 'JOBCOACH' as const, isSystemAdmin: false }

  it('an empty week sends nothing', () => {
    expect(
      composeDigest(
        reader,
        [{ key: 'interest', label: 'x', count: 0, href: '/' }],
        'https://a.example',
      ),
    ).toBeNull()
  })

  it('subject carries a total only; lines link into the product', () => {
    const mail = composeDigest(
      reader,
      [
        { key: 'interest', label: 'Neues Interesse', count: 3, href: '/opportunities' },
        { key: 'expiring', label: 'Ablaufende Dokumente', count: 0, href: '/residents' },
      ],
      'https://a.example',
    )!
    expect(mail.subject).toMatch(/: 3 Punkte$/)
    expect(mail.heading).toContain('Jobcoach')
    const links = mail.blocks.filter((b) => b.type === 'link')
    expect(links).toEqual([
      { type: 'link', label: '3 — Neues Interesse', url: 'https://a.example/opportunities' },
    ])
  })
})

describe('a client is reminded of their own dates, in their language', () => {
  const fact = (daysLeft: number, status = 'CONFIRMED'): ExpiringFact => ({
    id: `f${daysLeft}`,
    kind: 'PERMIT',
    resident: { id: 'r1', code: 'KL-X', displayName: 'Selam' },
    label: 'F',
    validUntil: new Date('2027-01-06T00:00:00Z'),
    daysLeft,
    status,
  })

  it('on milestone days only, and never for a fact staff rejected', () => {
    expect(dueReminders([fact(30), fact(29), fact(14, 'REJECTED')]).map((f) => f.id)).toEqual([
      'f30',
    ])
  })

  it('picks the first profile language the mail is written in, else German', () => {
    expect(reminderLocale(['ti', 'Arabisch'])).toBe('ar')
    expect(reminderLocale(['uk'])).toBe('uk')
    expect(reminderLocale(['ti'])).toBe('de')
    expect(reminderLocale(null)).toBe('de')
  })

  it('the subject names neither the document nor the date', () => {
    for (const locale of ['de', 'en', 'fr', 'uk', 'ru', 'ar', 'tr'] as const) {
      const words = reminderContent(fact(30), locale)
      expect(words.subject).not.toMatch(/2027|06|Bewilligung|permit/i)
      expect(words.body).toMatch(/2027/)
      expect(words.body).not.toContain('«0»')
    }
    expect(reminderContent(fact(30), 'ar').dir).toBe('rtl')
  })

  it('says it in the reader’s language, formally', () => {
    expect(reminderContent(fact(30), 'de').body).toMatch(/^Ihre Bewilligung/)
    expect(reminderContent(fact(30), 'fr').body).toMatch(/^Votre autorisation/)
  })
})

describe('digest sections: every queue, counts and links only', () => {
  const reader = (role: string, extra: Partial<DigestReader> = {}): DigestReader =>
    ({
      id: 'u',
      name: 'N',
      role,
      scope: 'OWN_DOMAIN',
      isSystemAdmin: false,
      clientIds: [],
      seatsByClient: new Map(),
      ...extra,
    }) as DigestReader
  const keysFor = (r: DigestReader) =>
    DIGEST_SECTIONS.filter((section) => section.appliesTo(r)).map((section) => section.key)

  it('has a section for client-found listings, partner drafts and open inspections', () => {
    expect(DIGEST_SECTIONS.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        'client-found',
        'partner-drafts',
        'inspections-unscheduled',
        'inspections-overdue',
      ]),
    )
  })

  it('gives each queue to the desk that works it — by permission', () => {
    expect(keysFor(reader('JOBCOACH'))).toEqual(
      expect.arrayContaining(['client-found', 'partner-drafts']),
    )
    expect(keysFor(reader('JOBCOACH'))).not.toContain('inspections-unscheduled')
    expect(keysFor(reader('LIEGENSCHAFTEN'))).toEqual(
      expect.arrayContaining(['inspections-unscheduled', 'inspections-overdue']),
    )
    expect(keysFor(reader('LIEGENSCHAFTEN'))).not.toContain('client-found')
    // External roles get no digest queue at all.
    expect(keysFor(reader('INSPEKTION'))).toEqual([])
    expect(keysFor(reader('TANDEM'))).toEqual([])
  })

  it('every section links inside the product and counts only the real world', () => {
    const source = readFileSync('src/lib/notifications/digest.ts', 'utf8')
    for (const section of DIGEST_SECTIONS) expect(section.href.startsWith('/')).toBe(true)
    expect(source).toMatch(/optionalResidentIdInWorld\(null, clientFoundListing\.residentId\)/)
    expect(source.match(/unitIdInWorld\(null, inspection\.housingUnitId\)/g)).toHaveLength(2)
  })
})
