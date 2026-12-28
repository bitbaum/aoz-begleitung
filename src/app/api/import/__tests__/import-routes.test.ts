/** The door of the import: who may, what a list needs, and nothing written before «save». */
import { zipSync, strToU8 } from 'fflate'

const user = vi.hoisted(() => ({ now: null as unknown }))
vi.mock('@/lib/auth', () => ({
  authorizeStaff: async () =>
    user.now ? { ok: true, user: user.now } : { ok: false, status: 401 },
}))
const save = vi.hoisted(() => vi.fn(async () => ({ created: 1, filled: 0, residentIds: ['r'] })))
vi.mock('@/lib/people-import/save', () => ({ savePeople: save }))
vi.mock('@/lib/people-import/plan', () => ({
  planPeople: async (_: unknown, people: object[]) =>
    people.map((person) => ({ ...person, kind: 'new', residentId: null })),
}))

import { POST } from '../../import/residents/route'

const send = (fields: Record<string, string | File>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  return POST(new Request('http://localhost/api/import/residents', { method: 'POST', body: form }))
}

beforeEach(() => {
  save.mockClear()
  user.now = { id: 'admin' }
})

it('refuses somebody who is not signed in', async () => {
  user.now = null
  expect((await send({ text: 'Name\nLea' })).status).toBe(401)
})

it('says what is missing: no list, or no column with a name', async () => {
  expect((await send({})).status).toBe(400)
  const answer = await send({ text: 'Farbe\nBlau' })
  expect(answer.status).toBe(400)
  expect((await answer.json()).error).toContain('Name')
})

it('shows the plan first and writes only when asked to', async () => {
  const preview = await (await send({ text: 'Vorname;Schuhgrösse\nLea;38' })).json()
  expect(preview.people).toMatchObject([{ row: 2, name: 'Lea', kind: 'new' }])
  expect(preview.columns).toEqual([
    { heading: 'Vorname', fills: 'Vorname' },
    { heading: 'Schuhgrösse', fills: null },
  ])
  expect(preview.saved).toBeNull()
  expect(save).not.toHaveBeenCalled()
  const saved = await (await send({ text: 'Vorname\nLea', save: '1' })).json()
  expect(saved.saved).toEqual({ created: 1, filled: 0 })
})

it('reads an Excel file as it is', async () => {
  const sheet = (rows: string[][]) =>
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
      .map(
        (cells, y) =>
          `<row r="${y + 1}">${cells
            .map((text, x) => `<c r="${'AB'[x]}${y + 1}" t="inlineStr"><is><t>${text}</t></is></c>`)
            .join('')}</row>`,
      )
      .join('')}</sheetData></worksheet>`
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const zip = zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    ),
    'xl/workbook.xml': strToU8(
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      sheet([
        ['Name', 'Sprache'],
        ['Jörg Müller', 'Deutsch'],
      ]),
    ),
  })
  const answer = await send({ file: new File([zip as BlobPart], 'liste.xlsx') })
  expect(answer.status).toBe(200)
  expect((await answer.json()).people).toMatchObject([{ name: 'Jörg Müller' }])
})
