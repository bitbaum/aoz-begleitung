import { describe, expect, it } from 'vitest'
import {
  CAREER_SUPPORT_LEVELS,
  CareerProfileInputSchema,
  DEFAULT_CAREER_SUPPORT_LEVEL,
  careerProfileHasContent,
  emptyCareerProfile,
  readCareerProfile,
  supportLevelRank,
} from '@/lib/config/career'
import { supportLevelOf } from '../support-level'
import { careerInputFor } from '../caseload'
import { cvUploadProblem } from '../cv-upload'

describe('the career profile', () => {
  it('is entirely optional and starts empty, shared, with a coach', () => {
    const empty = emptyCareerProfile()
    expect(careerProfileHasContent(empty)).toBe(false)
    expect(empty.shareWithCoaches).toBe(true)
    expect(empty.supportLevel).toBe('WITH_A_COACH')
    expect(empty.cvIncludePhoto).toBe(false)
  })

  it('accepts year or year-month dates and nothing finer', () => {
    const job = { role: 'Koch', from: '2019', to: '2021-06' }
    expect(CareerProfileInputSchema.safeParse({ experience: [job] }).success).toBe(true)
    expect(
      CareerProfileInputSchema.safeParse({ experience: [{ ...job, from: '2019-06-01' }] }).success,
    ).toBe(false)
    expect(
      CareerProfileInputSchema.safeParse({ experience: [{ ...job, from: '2022', to: '2020' }] })
        .success,
    ).toBe(false)
  })

  it('keeps one row per language and drops empty list lines', () => {
    const parsed = CareerProfileInputSchema.parse({
      languages: [
        { code: 'AR', level: 'NATIVE' },
        { code: 'ar', level: 'B1' },
      ],
      skills: ['Excel', '', 'excel', 'Kochen'],
    })
    expect(parsed.languages).toEqual([{ code: 'ar', level: 'NATIVE' }])
    expect(parsed.skills).toEqual(['Excel', 'Kochen'])
  })

  it('reads a stored row defensively: a bad entry is dropped, the rest kept', () => {
    const profile = readCareerProfile({
      headline: 'Koch',
      experience: [{ role: 'Koch' }, { role: '' }, 'garbage'],
      languages: [
        { code: 'de', level: 'B1' },
        { code: 'xx-y', level: 'B1' },
      ],
      supportLevel: 'SOMETHING_ELSE',
      shareWithCoaches: false,
    })
    expect(profile.experience).toHaveLength(1)
    expect(profile.languages).toEqual([{ code: 'de', level: 'B1' }])
    expect(profile.supportLevel).toBe(DEFAULT_CAREER_SUPPORT_LEVEL)
    expect(profile.shareWithCoaches).toBe(false)
  })

  it('support levels sort most help first', () => {
    expect(
      [...CAREER_SUPPORT_LEVELS].sort((a, b) => supportLevelRank(a) - supportLevelRank(b)),
    ).toEqual(['WITH_A_COACH', 'WITH_A_CHECK', 'ON_MY_OWN'])
  })
})

describe('getSupportLevel (pure half)', () => {
  it('defaults to WITH_A_COACH without a profile or with an unknown value', () => {
    expect(supportLevelOf(null)).toBe('WITH_A_COACH')
    expect(supportLevelOf({ supportLevel: 'NONSENSE' })).toBe('WITH_A_COACH')
    expect(supportLevelOf({ supportLevel: 'ON_MY_OWN' })).toBe('ON_MY_OWN')
  })
})

describe('what the job queue may read', () => {
  it('goals only when shared; the support level always', () => {
    const row = { supportLevel: 'WITH_A_CHECK', goalTasks: ['IT'], shareWithCoaches: false }
    expect(careerInputFor(row)).toEqual({ supportLevel: 'WITH_A_CHECK', goalTasks: [] })
    expect(careerInputFor({ ...row, shareWithCoaches: true }).goalTasks).toEqual(['IT'])
  })
})

describe('client CV uploads', () => {
  it('accept PDF and Word within 5 MB, nothing else', () => {
    expect(cvUploadProblem({ size: 1000, type: 'application/pdf' })).toBeNull()
    expect(
      cvUploadProblem({
        size: 1000,
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    ).toBeNull()
    expect(cvUploadProblem({ size: 1000, type: 'image/jpeg' })).toBe('wrongType')
    expect(cvUploadProblem({ size: 1000, type: 'image/svg+xml' })).toBe('wrongType')
    expect(cvUploadProblem({ size: 6 * 1024 * 1024, type: 'application/pdf' })).toBe('tooLarge')
    expect(cvUploadProblem({ size: 0, type: 'application/pdf' })).toBe('missingFile')
  })
})
