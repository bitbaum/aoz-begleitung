import { describe, expect, it } from 'vitest'
import { CareerProfileInputSchema } from '@/lib/config/career'
import { buildSimulatedCareerProfiles } from '../simulate'

const residents = Array.from({ length: 12 }, (_, i) => ({
  id: `sim-${i}`,
  displayName: `Sim ${i}`,
  languages: i % 2 ? ['AR', 'EN'] : ['UK'],
}))

describe('simulated career profiles', () => {
  const rows = buildSimulatedCareerProfiles(residents)

  it('only ever belong to the residents it was given', () => {
    const ids = new Set(residents.map((r) => r.id))
    expect(rows.every((row) => ids.has(row.residentId))).toBe(true)
  })

  it('leaves some residents without a profile (the default path must exist)', () => {
    expect(rows.length).toBeLessThan(residents.length)
    expect(rows.length).toBeGreaterThan(0)
  })

  it('varies: every support level, professionals and people starting from little', () => {
    expect(new Set(rows.map((r) => r.supportLevel))).toEqual(
      new Set(['ON_MY_OWN', 'WITH_A_CHECK', 'WITH_A_COACH']),
    )
    expect(rows.some((r) => r.experience.length === 0 && r.education.length === 0)).toBe(true)
    expect(rows.some((r) => r.education.some((e) => e.recognisedInCh === 'IN_PROGRESS'))).toBe(true)
    expect(rows.some((r) => !r.shareWithCoaches)).toBe(true)
  })

  it('is valid profile data and deterministic', () => {
    for (const row of rows) {
      const { residentId: _id, ...profile } = row
      expect(CareerProfileInputSchema.safeParse(profile).success).toBe(true)
    }
    expect(buildSimulatedCareerProfiles(residents)).toEqual(rows)
  })

  it('marks invented organisations as invented', () => {
    const orgs = rows.flatMap((r) => r.experience.map((e) => e.organisation)).filter(Boolean)
    expect(orgs.every((org) => /erfunden/.test(org!))).toBe(true)
  })
})
