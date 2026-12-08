import { readFileSync } from 'fs'
import { join } from 'path'

import { describe, expect, it } from 'vitest'

import {
  excludesPlaceholders,
  isRealRow,
  scopeFromFlags,
  type PlaceholderScope,
} from '@/lib/analytics/real-data'

import { parseApartmentsConfig } from '../../../../scripts/db/real/load'

/**
 * A seeded profile is not a client until someone claims it.
 *
 * Placeholder rows exist so a real person can take one over: plausible name,
 * real flat, real code, `isPlaceholder: true`. Until that takeover happens
 * there is nobody behind the row, and every pilot KPI has to say so.
 *
 * THE DIRECTION OF THE ERROR IS WHAT MAKES THIS URGENT. A placeholder left in
 * the numbers does not merely inflate a headcount — it reads as a client with
 * no labour-market contact, no German level recorded and no first meeting. So
 * the more placeholders exist to demonstrate the product, the WORSE the service
 * looks in the numbers it is judged on. Same failure as demo conflicts
 * reporting "67% mehr Konflikte · Verschlechterung", from the other side.
 *
 * And the opposite mistake is just as real: four of the live residents are
 * REAL clients who have never registered an account. Deriving "is a person"
 * from "has an Account" would erase four of the five people actually being
 * served. Placeholder-ness is provenance, fixed when the row is created.
 */

const ROOT = join(__dirname, '..', '..', '..', '..')

function sourceOf(relative: string): string {
  return readFileSync(join(ROOT, relative), 'utf8')
}

describe('the scope the KPIs exclude', () => {
  it('drops a placeholder', () => {
    const scope: PlaceholderScope = { residentIds: new Set(['placeholder-1']) }
    expect(isRealRow({ residentId: 'placeholder-1' }, scope)).toBe(false)
    expect(isRealRow({ residentId: 'real-1' }, scope)).toBe(true)
  })

  it('keeps a real client who never registered', () => {
    // A real client with no Account and no email: entirely real.
    const scope: PlaceholderScope = { residentIds: new Set(['placeholder-1']) }
    const rows = [{ residentId: 'hana' }, { residentId: 'placeholder-1' }, { residentId: 'noor' }]
    expect(excludesPlaceholders(rows, scope)).toEqual([
      { residentId: 'hana' },
      { residentId: 'noor' },
    ])
  })
})

describe('loadPlaceholderScope collects them', () => {
  const source = sourceOf('src/lib/analytics/real-data.ts')

  it('selects the flag at all', () => {
    // Under-selection is the silent failure here: a query that omits the
    // column leaves every placeholder looking like a client, and nothing
    // anywhere goes red.
    expect(source).toMatch(/isPlaceholder:\s*true/)
  })

  it('puts placeholders in the excluded set', () => {
    const scope = scopeFromFlags(
      [
        { id: 'placeholder-1', isPlaceholder: true, isSimulated: false },
        { id: 'emil', isPlaceholder: false, isSimulated: false },
      ],
      [],
    )
    expect([...scope.residentIds]).toEqual(['placeholder-1'])
  })

  it('does not rely on a code prefix for them', () => {
    // A placeholder's code must survive the takeover, and a code cannot be
    // re-prefixed afterwards, so prefix-matching could never have worked here.
    expect(source).toMatch(/cannot be re-prefixed/)
  })
})

describe('claiming a profile makes it a person', () => {
  const source = sourceOf('src/lib/auth/account.ts')

  it('clears the flag on registration', () => {
    expect(source).toMatch(/isPlaceholder:\s*false/)
  })

  it('does so on EVERY successful resident claim, not one branch', () => {
    // registerAccount succeeds down three paths. A claim through the wrong one
    // would leave a real client flagged fictional: dropped from the caseload
    // KPIs, and labelled a placeholder on a staff screen beside their name.
    const calls = [...source.matchAll(/clearPlaceholderFlag\(/g)].length
    // One definition plus a call at each of the two success returns.
    expect(calls).toBeGreaterThanOrEqual(3)
  })

  it('is a no-op for staff', () => {
    // Only a resident row carries the flag; a staff claim must not try.
    expect(source).toMatch(/identity\.kind !== 'resident'/)
  })
})

describe('the seed itself', () => {
  const script = sourceOf('scripts/db/seed-placeholders.ts')
  // The real flats are personal data and live in a gitignored local file; the
  // committed example shows the shape, and the loader is what both share.
  const example = parseApartmentsConfig(
    JSON.parse(sourceOf('scripts/db/real/apartments.example.json')),
  )

  it('marks every seeded profile', () => {
    expect(script).toMatch(/isPlaceholder:\s*true/)
  })

  it('never invents an address', () => {
    // Real AOZ stock, already in the database. The unit row is ACTIVATED by
    // code rather than inserted beside it; only the people are placeholders.
    expect(script).toMatch(/\.update\(housingUnit\)/)
    expect(script).toMatch(/eq\(housingUnit\.code, apartment\.unit\.code\)/)
  })

  it('reads its flats from the local config, never from a committed file', () => {
    expect(script).toMatch(/loadApartmentsConfig\(\)\.placeholders/)
    expect(example.placeholders.every((apartment) => apartment.placeholder)).toBe(true)
  })

  it('refuses to touch a flat holding a real client', () => {
    expect(script).toMatch(/isPlaceholder,\s*false\)/)
    expect(script).toMatch(/REAL client/)
  })

  it('leaves a bed free somewhere', () => {
    // A flat seeded to exactly full cannot demonstrate placing anyone, which
    // is the product's entire subject.
    const beds = example.placeholders.reduce((sum, a) => sum + a.unit.totalBeds, 0)
    const people = example.placeholders.reduce((sum, a) => sum + a.residents.length, 0)
    expect(example.placeholders.length).toBeGreaterThan(0)
    expect(beds).toBeGreaterThan(people)
  })

  it('rejects a config that puts more people in a room than it has beds', () => {
    const [flat] = example.placeholders
    const overfull = {
      placeholders: [
        { ...flat, residents: [...flat.residents, ...flat.residents, ...flat.residents] },
      ],
    }
    expect(() => parseApartmentsConfig(overfull)).toThrow(/more residents than beds/)
  })
})
