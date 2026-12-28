/**
 * A list of people, as an organisation has it, turned into what a client file
 * can hold. Pure: nothing is written, and nothing is invented. What a cell does
 * not say clearly stays unknown and is named in the notes.
 */
import Papa from 'papaparse'
import type { CareRoleId } from '@/lib/config/care'
import { RESIDENT_FACTORS } from '@/lib/config/resident-factors'
import { FACT_FIELDS, fieldOfHeading, plain, type ColumnField, type FactField } from './columns'

export type Cell = string | number | boolean | Date | null

export interface ListedPerson {
  /** As the list counts it: the heading is row 1. */
  row: number
  code: string | null
  name: string | null
  email: string | null
  /** The facts the list states, as the file stores them. */
  facts: Partial<Record<FactField | 'ageRange', string | number>> & { languages?: string[] }
  /** A colleague's name or address, per seat. */
  contacts: Partial<Record<CareRoleId, string>>
  notes: string[]
}

export interface ReadList {
  people: ListedPerson[]
  columns: { heading: string; field: ColumnField | null }[]
}

/** Excel saves lists in an older alphabet than the web: «Müller» must stay «Müller». */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Commas, semicolons or tabs: whatever the list, or the clipboard, uses. */
export function tableOfText(text: string): Cell[][] {
  return Papa.parse<string[]>(text.trim(), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: ['\t', ';', ',', '|'],
  }).data
}

const textOf = (cell: Cell | undefined): string =>
  cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? '').trim()

/** Words lists use for a value beside our own label for it. */
const VALUE_WORDS: Record<string, Record<string, string>> = {
  gender: {
    m: 'MALE',
    mann: 'MALE',
    herr: 'MALE',
    male: 'MALE',
    homme: 'MALE',
    w: 'FEMALE',
    f: 'FEMALE',
    frau: 'FEMALE',
    female: 'FEMALE',
    femme: 'FEMALE',
  },
  languages: {
    german: 'DE',
    allemand: 'DE',
    english: 'EN',
    anglais: 'EN',
    french: 'FR',
    francais: 'FR',
    arabic: 'AR',
    arabe: 'AR',
    dari: 'FA',
    persisch: 'FA',
    persian: 'FA',
    turkish: 'TR',
    turc: 'TR',
    ukrainian: 'UK',
    russian: 'RU',
    russe: 'RU',
    pashto: 'PS',
  },
}

function choiceOf(field: string, text: string): string | null {
  const factor = RESIDENT_FACTORS[field]
  if (!('options' in factor) || !('optionLabels' in factor)) return null
  const key = plain(text)
  if (!key) return null
  const labels: Record<string, string> = factor.optionLabels
  return (
    factor.options.find((option) => plain(option) === key || plain(labels[option] ?? '') === key) ??
    VALUE_WORDS[field]?.[key] ??
    // «Männlich» for «Männlich (er/ihm)»: the first word alone, if it names one option.
    (key.length > 3
      ? (factor.options.find((option) => plain(labels[option] ?? '').startsWith(key)) ?? null)
      : null)
  )
}

function factOf(field: FactField, text: string): string | number | null {
  const factor = RESIDENT_FACTORS[field]
  if (factor.type !== 'scale') return choiceOf(field, text)
  const value = Number(text)
  return Number.isInteger(value) && value >= factor.min && value <= factor.max ? value : null
}

const AGE_BANDS = [
  { from: 56, range: 'SENIOR' },
  { from: 41, range: 'MIDDLE_AGED' },
  { from: 26, range: 'ADULT' },
  { from: 18, range: 'YOUNG_ADULT' },
] as const

const bandOf = (age: number) => AGE_BANDS.find(({ from }) => age >= from)?.range ?? null

/** Whole years, from a date, a day «3.4.1990» or a year alone. */
export function ageOf(text: string, now: Date): number | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  const day = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text)
  const year = /^(\d{4})$/.exec(text)
  const [y, m, d] = iso
    ? [iso[1], iso[2], iso[3]]
    : day
      ? [day[3], day[2], day[1]]
      : year
        ? [year[1], '1', '1']
        : []
  if (!y) return null
  const born = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)))
  const hadBirthday =
    now.getUTCMonth() > born.getUTCMonth() ||
    (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() >= born.getUTCDate())
  const age = now.getUTCFullYear() - born.getUTCFullYear() - (hadBirthday ? 0 : 1)
  return age >= 0 && age < 120 ? age : null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function readPeople(table: readonly Cell[][], now = new Date()): ReadList {
  const [headings = [], ...rows] = table
  const columns = headings.map((cell) => ({
    heading: textOf(cell),
    field: fieldOfHeading(textOf(cell)),
  }))

  const people = rows.map((cells, index): ListedPerson => {
    const said = new Map<ColumnField, string>()
    columns.forEach(({ field }, at) => {
      const text = textOf(cells[at])
      if (field && text && !said.has(field)) said.set(field, text)
    })
    const notes: string[] = []
    const facts: ListedPerson['facts'] = {}
    const unclear = (text: string) => notes.push(`«${text}» nicht verstanden, bleibt offen`)

    for (const field of FACT_FIELDS) {
      const text = said.get(field)
      if (!text) continue
      const value = factOf(field, text)
      if (value === null) unclear(text)
      else facts[field] = value
    }

    const ageText = said.get('ageRange')
    const birth = said.get('birth')
    const range =
      (ageText && (choiceOf('ageRange', ageText) ?? bandOf(Number(ageText)))) ||
      (birth && bandOf(ageOf(birth, now) ?? Number.NaN))
    if (range) facts.ageRange = range
    else if (ageText || birth) unclear(ageText ?? birth!)

    const spoken = (said.get('languages') ?? '').split(/[,;/]|\bund\b|\band\b/).map((s) => s.trim())
    const languages = spoken.filter(Boolean).map((text) => choiceOf('languages', text) ?? 'OTHER')
    if (languages.length > 0) facts.languages = [...new Set(languages)]

    const email = said.get('email')?.toLowerCase() ?? null
    if (email && !EMAIL.test(email)) unclear(email)

    const contacts: ListedPerson['contacts'] = {}
    for (const [field, text] of said) {
      if (field.startsWith('contact:')) contacts[field.slice(8) as CareRoleId] = text
    }
    const name =
      [said.get('firstName'), said.get('lastName')].filter(Boolean).join(' ') || said.get('name')
    return {
      row: index + 2,
      code: said.get('code')?.toUpperCase() ?? null,
      name: name?.slice(0, 100) || null,
      email: email && EMAIL.test(email) ? email : null,
      facts,
      contacts,
      notes,
    }
  })
  return { people, columns: columns.filter(({ heading }) => heading !== '') }
}
