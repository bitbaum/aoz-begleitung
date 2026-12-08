/**
 * Intake must not force invented facts (dogfooding 2026-12-08): a person
 * nobody has met yet is valid with only a name, and every unanswered fact is
 * stored as null — "Noch nicht bekannt" — never as a default.
 */
import { ResidentInputSchema, validateFormData } from '../schemas'
import { RESIDENT_FACTORS, getFactorValueLabel } from '@/lib/config/resident-factors'

function form(entries: Record<string, string | string[]>) {
  const fd = new FormData()
  for (const [key, value] of Object.entries(entries)) {
    for (const v of Array.isArray(value) ? value : [value]) fd.append(key, v)
  }
  return fd
}

describe('intake with unknown facts', () => {
  it('a person with only a name is valid, and every fact is null — no defaults', () => {
    const data = validateFormData(ResidentInputSchema, form({ displayName: 'Amina' }))
    expect(data.displayName).toBe('Amina')
    for (const id of [
      'ageRange',
      'gender',
      'familyStatus',
      'sleepSchedule',
      'noiseTolerance',
      'cleanlinessPractice',
      'cleanlinessExpectation',
      'chaosTolerance',
      'guestTolerance',
      'socialStyle',
      'conflictStyle',
      'smokingStatus',
      'mobilityNeeds',
      'medicalEquipment',
      'petTolerance',
      'sharedBathroom',
      'sharedKitchen',
      'privacyNeed',
      'choresContribution',
      'recyclingKnowledge',
      'roomSharingStatus',
      'hasNightDisturbances',
      'needsQuietEnvironment',
      'hasSleepEquipment',
      'livingSkillsSupport',
      'interpreterNeed',
    ] as const) {
      expect({ id, value: data[id] }).toEqual({ id, value: null })
    }
    expect(data.languages).toEqual([])
  })

  it('"Noch nicht bekannt" submits blank and stays null; an answer is kept', () => {
    const data = validateFormData(
      ResidentInputSchema,
      form({
        sleepSchedule: '',
        noiseTolerance: '',
        smokingStatus: 'NON_SMOKER',
        privacyNeed: '4',
      }),
    )
    expect(data.sleepSchedule).toBeNull()
    expect(data.noiseTolerance).toBeNull()
    expect(data.smokingStatus).toBe('NON_SMOKER')
    expect(data.privacyNeed).toBe(4)
  })

  it('yes / no / unknown are three answers: "false" is a no, not a yes', () => {
    const data = validateFormData(
      ResidentInputSchema,
      form({ sharedBathroom: 'false', sharedKitchen: 'true', petTolerance: '' }),
    )
    expect(data.sharedBathroom).toBe(false)
    expect(data.sharedKitchen).toBe(true)
    expect(data.petTolerance).toBeNull()
  })

  it('an invalid value is still refused', () => {
    expect(() => validateFormData(ResidentInputSchema, form({ noiseTolerance: '9' }))).toThrow()
  })

  it('no intake fact is required any more', () => {
    expect(Object.values(RESIDENT_FACTORS).filter((f) => f.required)).toEqual([])
  })

  it('an unknown value is labelled "Noch nicht bekannt"', () => {
    expect(getFactorValueLabel('sleepSchedule', null)).toBe('Noch nicht bekannt')
    expect(getFactorValueLabel('languages', [])).toBe('Noch nicht bekannt')
  })
})
