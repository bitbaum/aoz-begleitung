import { describe, expect, it } from 'vitest'
import { emptyCareerProfile } from '@/lib/config/career'
import {
  CV_ASSIST_FIELDS,
  applyProposal,
  assistFailureCode,
  defaultSelection,
  prepareAssistText,
  proposalFromValues,
  redactContactDetails,
} from '../assist'
import { documentXmlText } from '../cv-text'

describe('what the AI helper may touch', () => {
  it('never sees the choices that are the client’s alone', () => {
    const names = CV_ASSIST_FIELDS.map((f) => f.name)
    for (const forbidden of [
      'supportLevel',
      'shareWithCoaches',
      'goalTasks',
      'goalRoles',
      'hoursPerWeek',
      'availableFrom',
      'cvName',
      'cvEmail',
      'cvPhone',
      'cvPlace',
      'cvIncludePhoto',
    ]) {
      expect(names).not.toContain(forbidden)
    }
  })
})

describe('contact details never leave', () => {
  it('removes e-mail and phone numbers but keeps the timeline', () => {
    const text = redactContactDetails(
      'Amina K., amina.k@example.org, +41 79 123 45 67, 044 123 45 67\nKoch 03.2019 - 06.2021\n2015 – 2019 Schule',
    )
    expect(text).not.toContain('example.org')
    expect(text).not.toContain('79 123')
    expect(text).not.toContain('044 123')
    expect(text).toContain('03.2019 - 06.2021')
    expect(text).toContain('2015 – 2019')
  })

  it('caps the length sent', () => {
    expect(prepareAssistText('a'.repeat(50_000)).length).toBe(15_000)
  })
})

describe('the proposal', () => {
  it('folds numbered slots into entries and drops what does not validate', () => {
    const proposal = proposalFromValues({
      headline: 'Elektriker',
      skills: ['Schaltpläne', ''],
      language1Code: 'ar',
      language1Level: 'NATIVE',
      language2Code: 'de',
      language2Level: null, // no level stated → no row
      experience1Role: 'Elektriker',
      experience1Organisation: 'Werkstatt',
      experience1From: '2015',
      experience1To: 'last year', // not a date → dropped, entry kept
      experience2Role: '', // empty slot → no entry
      education1What: 'Lehre',
      education1Recognised: 'MAYBE', // not an option → entry invalid
      drivingLicences: ['B', 'Z'],
    })
    expect(proposal.languages).toEqual([{ code: 'ar', level: 'NATIVE' }])
    expect(proposal.experience).toEqual([
      expect.objectContaining({ role: 'Elektriker', from: '2015', to: null }),
    ])
    expect(proposal.education).toEqual([])
    expect(proposal.skills).toEqual(['Schaltpläne'])
    expect(proposal.drivingLicences).toEqual(['B'])
  })

  it('never overwrites what the client wrote, and skips duplicates', () => {
    const current = {
      ...emptyCareerProfile(),
      headline: 'Mein Satz',
      languages: [{ code: 'ar', level: 'NATIVE' as const }],
      experience: [
        {
          role: 'Elektriker',
          organisation: 'Werkstatt',
          place: null,
          from: null,
          to: null,
          current: false,
          description: null,
        },
      ],
    }
    const proposal = proposalFromValues({
      headline: 'Anderer Satz',
      language1Code: 'ar',
      language1Level: 'B1',
      language2Code: 'fr',
      language2Level: 'A2',
      experience1Role: 'elektriker',
      experience1Organisation: 'WERKSTATT',
      experience2Role: 'Lagerist',
    })
    const selection = defaultSelection(proposal, current)
    expect(selection.headline).toBe(false)
    expect(selection.languages).toEqual([1])
    expect(selection.experience).toEqual([1])

    const next = applyProposal(current, proposal, {
      ...selection,
      languages: [0, 1],
      experience: [0, 1],
    })
    expect(next.headline).toBe('Mein Satz')
    expect(next.languages).toEqual([
      { code: 'ar', level: 'NATIVE' },
      { code: 'fr', level: 'A2' },
    ])
    expect(next.experience.map((e) => e.role)).toEqual(['Elektriker', 'Lagerist'])
    expect(next.supportLevel).toBe(current.supportLevel)
  })

  it('maps any failure to a code the portal knows', () => {
    expect(assistFailureCode('nothingFound')).toBe('nothingFound')
    expect(assistFailureCode('Groq said 500')).toBe('unavailable')
  })
})

describe('reading a Word file', () => {
  it('keeps paragraphs and unescapes entities', () => {
    expect(
      documentXmlText(
        '<w:p><w:r><w:t>Koch &amp; Kellner</w:t></w:r></w:p><w:p><w:r><w:t>2019</w:t></w:r></w:p>',
      ),
    ).toBe('Koch & Kellner\n2019')
  })
})
