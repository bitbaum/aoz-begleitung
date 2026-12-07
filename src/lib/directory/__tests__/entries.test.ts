import { describe, expect, it } from 'vitest'
import { CLIENT_VISIBLE_KINDS, DIRECTORY_KINDS } from '@/lib/config/directory'
import {
  clientFactFromEntry,
  entryAttributes,
  entryFitsFact,
  filterDirectory,
  parseDirectoryEntryInput,
  type DirectoryEntryRow,
} from '@/lib/directory/entries'

const row = (over: Partial<DirectoryEntryRow>): DirectoryEntryRow => ({
  id: 'e',
  kind: 'DENTIST',
  name: 'Praxis',
  address: 'Badenerstrasse 1',
  town: 'Zürich',
  phone: '044 000 00 00',
  email: null,
  website: null,
  openingHours: null,
  languages: [],
  attributes: {},
  active: true,
  ...over,
})

describe('the staff form', () => {
  it('keeps only the attributes the kind declares', () => {
    const parsed = parseDirectoryEntryInput({
      kind: 'DENTIST',
      name: 'Zahnarztpraxis Limmat',
      languages: ['ti', 'de', 'zz'],
      attributes: ['takesNewPatients', 'freeOfCharge'],
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.value.attributes).toEqual({ takesNewPatients: true })
    expect(parsed.value.languages).toEqual(['ti', 'de'])
  })

  it('refuses a kind the configuration does not know', () => {
    expect(parseDirectoryEntryInput({ kind: 'ORACLE', name: 'Delphi' }).ok).toBe(false)
  })

  it('refuses a website that is not a link', () => {
    const parsed = parseDirectoryEntryInput({
      kind: 'OTHER',
      name: 'X Y',
      website: 'javascript:alert(1)',
    })
    expect(parsed.ok).toBe(false)
  })

  it('every configured kind has a zod object for its attributes', () => {
    for (const kind of DIRECTORY_KINDS) expect(typeof kind.attributes.safeParse).toBe('function')
  })
})

describe('the filter', () => {
  const entries = [
    row({ id: 'a', languages: ['ti'], attributes: { takesNewPatients: true } }),
    row({ id: 'b', languages: ['de'] }),
    row({ id: 'c', kind: 'EMPLOYER' }),
    row({ id: 'd', active: false, languages: ['ti'] }),
  ]

  it('finds a dentist who speaks Tigrinya and takes new patients', () => {
    const found = filterDirectory(entries, {
      language: 'ti',
      newPatients: true,
      audience: 'client',
    })
    expect(found.map((e) => e.id)).toEqual(['a'])
  })

  it('never shows clients a retired entry or a staff-only kind', () => {
    expect(CLIENT_VISIBLE_KINDS).not.toContain('EMPLOYER')
    expect(filterDirectory(entries, { audience: 'client' }).map((e) => e.id)).toEqual(['a', 'b'])
    expect(filterDirectory(entries, { audience: 'staff' })).toHaveLength(4)
  })

  it('reads attributes written by an older kind list without throwing', () => {
    expect(entryAttributes({ kind: 'GONE', attributes: { x: 1 } })).toEqual({})
    expect(entryAttributes({ kind: 'DENTIST', attributes: 'garbage' })).toEqual({})
  })
})

describe('a client fact picked from the directory', () => {
  it('fits only the right kind of fact', () => {
    expect(entryFitsFact(row({}), 'HEALTH_CONTACT')).toBe(true)
    expect(entryFitsFact(row({}), 'INSURANCE')).toBe(false)
    expect(entryFitsFact(row({ kind: 'INSURER' }), 'INSURANCE')).toBe(true)
    expect(entryFitsFact(row({ active: false }), 'HEALTH_CONTACT')).toBe(false)
  })

  it('copies the canonical name, number and address, so the free text stays filled', () => {
    expect(clientFactFromEntry(row({}), 'Zahnarztpraxis')).toEqual({
      name: 'Praxis',
      insurerName: 'Praxis',
      profession: 'Zahnarztpraxis',
      phone: '044 000 00 00',
      address: 'Badenerstrasse 1, Zürich',
    })
  })
})
