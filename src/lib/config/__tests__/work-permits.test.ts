import { readFileSync } from 'fs'
import { join } from 'path'
import {
  CLIENT_PERMIT_LETTERS,
  ELIGIBILITY_LABELS,
  N_VOLUNTEERING_MAX_HOURS,
  OFFICIAL_PERMIT_SOURCES,
  eligibilityLabel,
  hiddenByDefault,
  parsePermitLetter,
  permitLetterFromClientPermit,
  type ClientPermitLetter,
  type EligibilityListing,
} from '../work-permits'
import { OPPORTUNITY_KINDS, WORK_OPPORTUNITY_KINDS } from '../opportunities'
import { availableLocales, getDictionary } from '@/lib/i18n'
import { de } from '@/lib/i18n/dictionaries/de'
import { eligibilityKey, eligibilityText } from '@/lib/i18n/opportunity-labels'
import { createTranslator } from '@/lib/i18n'

const listing = (overrides: Partial<EligibilityListing>): EligibilityListing => ({
  kind: 'EMPLOYMENT',
  hoursPerWeek: null,
  permitRequirement: 'EMPLOYER_NOTIFIES',
  programme: null,
  ...overrides,
})

describe('the permit matrix — what usually applies, per listing and chosen letter', () => {
  it('B, F and S: work is usually just a notification by the employer', () => {
    for (const letter of ['B', 'F', 'S'] as const) {
      for (const kind of WORK_OPPORTUNITY_KINDS) {
        expect({ letter, kind, label: eligibilityLabel(listing({ kind }), letter) }).toEqual({
          letter,
          kind,
          label: 'NOTIFICATION',
        })
      }
    }
  })

  it('a listing that states a stricter route says so, even for B/F/S', () => {
    expect(eligibilityLabel(listing({ permitRequirement: 'PERMIT_REQUIRED' }), 'B')).toBe(
      'LISTING_SAYS_PERMIT',
    )
  })

  it('C: no restrictions on work', () => {
    for (const kind of WORK_OPPORTUNITY_KINDS) {
      expect(eligibilityLabel(listing({ kind }), 'C')).toBe('NO_RESTRICTION')
    }
  })

  it('N: a job needs a permit the employer applies for — possible, not guaranteed', () => {
    expect(eligibilityLabel(listing({ kind: 'EMPLOYMENT' }), 'N')).toBe('PERMIT_POSSIBLE')
    expect(eligibilityLabel(listing({ kind: 'APPRENTICESHIP' }), 'N')).toBe('N_APPRENTICESHIP')
    expect(eligibilityLabel(listing({ kind: 'INTERNSHIP' }), 'N')).toBe('N_INTERNSHIP')
  })

  it('N: volunteering needs a permit and is capped at 6 hours a week', () => {
    const volunteering = { kind: 'VOLUNTEERING', permitRequirement: 'NONE' }
    expect(eligibilityLabel(listing({ ...volunteering, hoursPerWeek: null }), 'N')).toBe(
      'N_VOLUNTEERING',
    )
    expect(
      eligibilityLabel(listing({ ...volunteering, hoursPerWeek: N_VOLUNTEERING_MAX_HOURS }), 'N'),
    ).toBe('N_VOLUNTEERING')
    expect(
      eligibilityLabel(
        listing({ ...volunteering, hoursPerWeek: N_VOLUNTEERING_MAX_HOURS + 1 }),
        'N',
      ),
    ).toBe('USUALLY_NOT_POSSIBLE')
    // Community service is unpaid too: same rule.
    expect(eligibilityLabel(listing({ kind: 'COMMUNITY_SERVICE', hoursPerWeek: 8 }), 'N')).toBe(
      'USUALLY_NOT_POSSIBLE',
    )
  })

  it('volunteering needs no permit for B, F, S and C', () => {
    for (const letter of ['B', 'F', 'S', 'C'] as const) {
      expect(eligibilityLabel(listing({ kind: 'VOLUNTEERING', hoursPerWeek: 20 }), letter)).toBe(
        'NO_PERMIT',
      )
    }
  })

  it('an occupation programme needs no permit — for N too', () => {
    for (const letter of CLIENT_PERMIT_LETTERS) {
      expect(
        eligibilityLabel(listing({ kind: 'OCCUPATION_PROGRAMME', programme: 'GEP' }), letter),
      ).toBe('NO_PERMIT')
    }
    expect(eligibilityLabel(listing({ kind: 'OCCUPATION_PROGRAMME' }), null)).toBe('NO_PERMIT')
  })

  it('a canton IAZH offer is usually not open to N', () => {
    const iazh = listing({ kind: 'OCCUPATION_PROGRAMME', programme: 'IAZH' })
    expect(eligibilityLabel(iazh, 'N')).toBe('USUALLY_NOT_POSSIBLE')
    expect(eligibilityLabel(iazh, 'B')).toBe('NO_PERMIT')
    expect(eligibilityLabel(iazh, 'UNSURE')).toBe('CHECK_FIRST')
  })

  it('"not sure" (or nothing chosen) shows the check-first label on everything else', () => {
    for (const kind of OPPORTUNITY_KINDS.filter((k) => k !== 'OCCUPATION_PROGRAMME')) {
      expect(eligibilityLabel(listing({ kind }), 'UNSURE')).toBe('CHECK_FIRST')
      expect(eligibilityLabel(listing({ kind }), null)).toBe('CHECK_FIRST')
    }
  })

  it('gives every kind × letter a label — none falls through', () => {
    for (const kind of OPPORTUNITY_KINDS) {
      for (const letter of [...CLIENT_PERMIT_LETTERS, null] as (ClientPermitLetter | null)[]) {
        expect(ELIGIBILITY_LABELS).toContain(eligibilityLabel(listing({ kind }), letter))
      }
    }
  })

  it('hides only "usually not possible" by default — and nothing else', () => {
    expect(ELIGIBILITY_LABELS.filter(hiddenByDefault)).toEqual(['USUALLY_NOT_POSSIBLE'])
  })
})

describe('the letter is the reader’s own', () => {
  it('parses only the letters on offer', () => {
    expect(parsePermitLetter('n')).toBe('N')
    expect(parsePermitLetter('UNSURE')).toBe('UNSURE')
    expect(parsePermitLetter('L')).toBeNull()
    expect(parsePermitLetter(undefined)).toBeNull()
  })

  it('prefills from a ClientPermit only for a real letter', () => {
    expect(permitLetterFromClientPermit('F')).toBe('F')
    expect(permitLetterFromClientPermit('OTHER')).toBeNull()
    expect(permitLetterFromClientPermit('UNSPECIFIED')).toBeNull()
    expect(permitLetterFromClientPermit(null)).toBeNull()
  })

  it('the matrix reads no stored fact about a person', () => {
    // Inputs are the listing and the chosen letter — the module must not
    // import the database or client facts.
    const source = readFileSync(join(__dirname, '..', 'work-permits.ts'), 'utf8')
    expect(source).not.toMatch(/from '@\/lib\/db'|clientPermit|client-facts/)
  })
})

describe('the words — a label, never a verdict', () => {
  const t = createTranslator('de')

  it('every label has its own sentence in every offered language', () => {
    // Presence in the dictionary, not a non-empty render: a missing key falls
    // back to German and would pass a "non-empty" check.
    const offered = availableLocales()
    expect(offered.length).toBeGreaterThanOrEqual(7)
    for (const locale of offered) {
      const dictionary = getDictionary(locale.id)
      for (const key of [...ELIGIBILITY_LABELS.map(eligibilityKey), 'board.checkFirst' as const]) {
        expect({ locale: locale.id, key, present: Boolean(dictionary[key]) }).toEqual({
          locale: locale.id,
          key,
          present: true,
        })
      }
    }
  })

  it('no German label tells a person they may or may not work', () => {
    for (const label of ELIGIBILITY_LABELS) {
      expect(eligibilityText(t, label)).not.toMatch(
        /\bSie dürfen\b|\bSie können nicht\b|\berlaubt Ihnen\b/,
      )
    }
  })

  it('the check-first sentence exists and points to the team', () => {
    expect(de['board.checkFirst']).toMatch(/Team/)
  })

  it('links to the official pages', () => {
    expect(OFFICIAL_PERMIT_SOURCES.map((s) => new URL(s.href).hostname)).toEqual([
      'www.zh.ch',
      'www.sem.admin.ch',
      'www.aoz.ch',
    ])
  })
})
