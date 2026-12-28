import en from '@/lib/i18n/staff/en.json'
import fr from '@/lib/i18n/staff/fr.json'
import { fieldOfHeading, TEMPLATE_HEADINGS } from '../columns'
import { ageOf, decodeText, readPeople, tableOfText } from '../read'

const now = new Date('2026-12-28')
const read = (text: string) => readPeople(tableOfText(text), now)

it('reads a list as an office has it: own headings, semicolons, Swiss dates', () => {
  const { people, columns } = read(
    'Nr.;Vorname;Nachname;E-Mail-Adresse;Muttersprache;Geburtsdatum;Geschlecht;Jobcoach;AHV-Nr.\n' +
      'k-17;Lea;Muster;Lea@Example.org;Arabisch / Englisch;3.4.1990;w;Anna Beispiel;756.1\n',
  )
  expect(people).toEqual([
    {
      row: 2,
      code: 'K-17',
      name: 'Lea Muster',
      email: 'lea@example.org',
      facts: { gender: 'FEMALE', ageRange: 'ADULT', languages: ['AR', 'EN'] },
      contacts: { JOB: 'Anna Beispiel' },
      notes: [],
    },
  ])
  expect(columns.filter(({ field }) => field === null)).toEqual([
    { heading: 'AHV-Nr.', field: null },
  ])
})

it('takes what is pasted from a spreadsheet', () => {
  expect(read('Name\tAlter\nBo Muster\t19').people[0]).toMatchObject({
    name: 'Bo Muster',
    facts: { ageRange: 'YOUNG_ADULT' },
  })
})

it('leaves open what a cell does not say clearly, and says so', () => {
  const [person] = read('Name,Geschlecht,Alter,E-Mail\nBo,?,jung,bo(at)example').people
  expect(person.facts).toEqual({})
  expect(person.email).toBeNull()
  expect(person.notes).toHaveLength(3)
})

it('still reads the list the product itself used to hand out', () => {
  const [person] = read(
    'code,ageRange,gender,familyStatus,noiseTolerance,languages\nR-1,ADULT,MALE,SINGLE,3,"de,en"',
  ).people
  expect(person.facts).toEqual({
    ageRange: 'ADULT',
    gender: 'MALE',
    familyStatus: 'SINGLE',
    noiseTolerance: 3,
    languages: ['DE', 'EN'],
  })
})

it('keeps umlauts of a list saved by Excel', () => {
  expect(decodeText(Uint8Array.from([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72]))).toBe('Müller')
  expect(decodeText(new TextEncoder().encode('Müller'))).toBe('Müller')
})

it('counts whole years', () => {
  expect(ageOf('28.12.2008', now)).toBe(18)
  expect(ageOf('29.12.2008', now)).toBe(17)
  expect(ageOf('1990', now)).toBe(36)
  expect(ageOf('bald', now)).toBeNull()
})

it.each([{}, en, fr] as Record<string, string>[])(
  'reads the empty list it hands out, in every language a team works in',
  (words) => {
    const headings = TEMPLATE_HEADINGS.map((heading) => words[heading] ?? heading)
    expect(headings.filter((heading) => fieldOfHeading(heading) === null)).toEqual([])
  },
)
