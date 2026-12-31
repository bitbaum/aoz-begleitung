import { describe, expect, it } from 'vitest'
import { emptyCareerProfile } from '@/lib/config/career'
import { applicationMail, followUpMail, mailtoHref, repairMail } from '../mails'
import { CLIENT_MESSAGES, clientMessage } from '../messages'
import { suggestPlaces, type OpenPlace } from '../places'
import { preparedStep, sameWork } from '../types'

const values = () => ({ title: 'Küchenhilfe', goal: 'Arbeit', date: '1.2.2027', what: 'Hausrat' })

describe('messages to a client', () => {
  it('are complete in every language staff can reach', () => {
    for (const language of ['de', 'en', 'fr', 'uk', 'ru', 'ar', 'tr']) {
      for (const id of CLIENT_MESSAGES) {
        const { text, translation } = clientMessage(
          id,
          { name: 'Selam', languages: [language] },
          'Franziska',
          values,
        )
        expect(`${text}${translation?.text ?? ''}`).not.toMatch(/\{\w+\}|prepared\./)
        expect(text).toMatch(/^Guten Tag Selam\n\n[\s\S]+\n\nFranziska$/)
        expect(translation === null).toBe(language === 'de')
        if (translation) expect(translation.text).not.toBe(text)
      }
    }
  })

  it('keeps a title that looks like a placeholder as it is', () => {
    const { text } = clientMessage('request', { name: '{title}' }, 'F', () => ({ title: 'X' }))
    expect(text).toContain('Guten Tag {title}')
  })
})

describe('letters', () => {
  const listing = { title: 'Küchenhilfe', contactName: 'Herr Amrein' }

  it('say what is on file and nothing else', () => {
    const base = { name: 'Selam', sender: 'Franziska', listing, isWork: true, withCv: false }
    const without = applicationMail({ ...base, profile: null })
    expect(without.text).toContain('Guten Tag Herr Amrein')
    expect(without.text).not.toMatch(/Erfahrung|Sprachen|Anhang|null|undefined/)
    const withProfile = applicationMail({
      ...base,
      withCv: true,
      profile: {
        ...emptyCareerProfile(),
        languages: [{ code: 'de', level: 'A2' }],
        hoursPerWeek: 20,
      },
    })
    expect(withProfile.text).toContain('Sprachen: Deutsch (A2).')
    expect(withProfile.text).toContain('20 Stunden pro Woche')
    expect(withProfile.text).toContain('Anhang')
    expect(withProfile.text).not.toContain('Erfahrung')
  })

  it('ask again with the date of the first letter', () => {
    const mail = followUpMail({
      name: 'Selam',
      sender: 'F',
      since: new Date('2026-12-14T09:00:00Z'),
      listing: { ...listing, contactName: null },
    })
    expect(mail.text).toMatch(/^Guten Tag\n\nAm 14\. Dezember/)
  })

  it('order a repair without saying the same thing twice', () => {
    const mail = repairMail({
      sender: 'F',
      title: 'Heizung kalt',
      description: 'Heizung kalt',
      address: 'Musterweg 1',
      location: null,
      since: new Date('2026-12-14T09:00:00Z'),
    })
    expect(mail.text.match(/Heizung kalt/g)).toHaveLength(1)
  })

  it('open a mail program with address, subject and lines', () => {
    const href = mailtoHref('kontakt@work.example', { subject: 'A & B', text: 'Eins\nZwei?' })
    expect(href).toBe('mailto:kontakt@work.example?subject=A%20%26%20B&body=Eins%0D%0AZwei%3F')
    expect(mailtoHref(null, { subject: 'A', text: 'B' })).toMatch(/^mailto:\?subject/)
  })
})

describe('places that fit', () => {
  const place = (over: Partial<OpenPlace>): OpenPlace => ({
    id: 'a',
    title: 'A',
    organisation: 'Betrieb',
    taskMix: { KITCHEN: 'MAIN' },
    germanLevel: 'A2',
    hoursPerWeek: 20,
    ...over,
  })
  const wishes = { goalTasks: ['KITCHEN'], goalRoles: [], german: 'A2', hoursPerWeek: 30 } as const

  it('need a wish they meet, and say why they fit', () => {
    expect(suggestPlaces([place({})], { ...wishes, goalTasks: [] })).toEqual([])
    expect(suggestPlaces([place({ taskMix: { IT: 'MAIN' } })], wishes)).toEqual([])
    const [best] = suggestPlaces([place({})], wishes)
    expect(best.reasons).toHaveLength(3)
    expect(best.gap).toBeNull()
  })

  it('name a gap and put it last, but hide nothing', () => {
    const found = suggestPlaces([place({ id: 'hard', germanLevel: 'B2' }), place({})], wishes)
    expect(found.map((row) => row.id)).toEqual(['a', 'hard'])
    expect(found[1].gap).toContain('B2')
  })

  it('hold nothing against a place that nobody stated', () => {
    const [found] = suggestPlaces([place({ germanLevel: 'B2' })], { ...wishes, german: null })
    expect(found.gap).toBeNull()
    expect(found.reasons).toHaveLength(2)
  })
})

describe('steps', () => {
  it('know whom or what they are about', () => {
    expect(preparedStep('quiet:app-1')).toEqual({ kind: 'quiet', subject: 'app-1' })
    expect(preparedStep('caseload:NO_ENGAGEMENT:res-1')).toEqual({
      kind: 'caseload',
      subject: 'res-1',
    })
    expect(preparedStep('followUp:i-1')).toEqual({ kind: 'followUp', subject: 'i-1' })
    expect(preparedStep('approvals')).toBeNull()
  })

  it('treat one application as one piece of work, whatever put it on the list', () => {
    expect(sameWork('quiet:app-1')).toContain('request:app-1')
    expect(sameWork('repair:1')).toEqual(['repair:1'])
  })
})
