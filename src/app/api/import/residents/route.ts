import { NextResponse } from 'next/server'
import { authorizeStaff } from '@/lib/auth'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { logger } from '@/lib/logger'
import { nameOfField } from '@/lib/people-import/columns'
import { planPeople } from '@/lib/people-import/plan'
import { decodeText, readPeople, tableOfText, type Cell } from '@/lib/people-import/read'
import { savePeople } from '@/lib/people-import/save'
import { IMPORT_MAX_BYTES, IMPORT_MAX_PEOPLE, type ImportAnswer } from '@/lib/people-import/answer'

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

/** An .xlsx is a zip file and says so in its first two bytes. */
const isExcel = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b

async function tableOf(form: FormData): Promise<Cell[][] | null> {
  const file = form.get('file')
  if (file instanceof File && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (!isExcel(bytes)) return tableOfText(decodeText(bytes))
    const { readSheet } = await import('read-excel-file/node')
    return (await readSheet(Buffer.from(bytes))) as Cell[][]
  }
  const text = String(form.get('text') ?? '')
  return text.trim() ? tableOfText(text) : null
}

/**
 * POST: a list of people, as a file or pasted. Without `save` it only says what
 * would happen; with it, the same plan is made again and carried out.
 */
export async function POST(request: Request) {
  const auth = await authorizeStaff('import:write')
  if (!auth.ok) {
    return refuse(
      auth.status === 401 ? 'Nicht authentifiziert' : ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS,
      auth.status,
    )
  }
  if (Number(request.headers.get('content-length') ?? 0) > IMPORT_MAX_BYTES + 10_000)
    return refuse('Die Datei ist zu gross (höchstens 5 MB).', 413)
  const form = await request.formData()

  let table: Cell[][] | null
  try {
    table = await tableOf(form)
  } catch (error) {
    logger.errorWithCause('Reading a list of people failed', error)
    return refuse('Die Datei konnte nicht gelesen werden. Fügen Sie die Zeilen direkt ein.', 400)
  }
  if (!table || table.length < 2)
    return refuse(
      'Es braucht eine Zeile mit Überschriften und darunter mindestens eine Person.',
      400,
    )
  if (table.length > IMPORT_MAX_PEOPLE + 1)
    return refuse('Bitte höchstens 5000 Personen auf einmal.', 413)

  const list = readPeople(table)
  if (!list.columns.some(({ field }) => field === 'code' || /name/i.test(field ?? '')))
    return refuse('Keine Spalte mit dem Namen gefunden. Nennen Sie eine Spalte «Name».', 400)

  try {
    const plan = await planPeople(auth.user, list.people)
    const saved = form.get('save')
      ? await savePeople(auth.user, plan, { sameNameToo: form.get('sameName') === 'on' })
      : null
    const answer: ImportAnswer = {
      columns: list.columns.map(({ heading, field }) => ({
        heading,
        fills: field && nameOfField(field),
      })),
      people: plan.map(({ row, name, code, kind, notes, residentId }) => ({
        row,
        name: name ?? code ?? '',
        kind,
        notes,
        residentId,
      })),
      saved: saved && { created: saved.created, filled: saved.filled },
    }
    return NextResponse.json(answer)
  } catch (error) {
    logger.errorWithCause('Importing a list of people failed', error, { rows: table.length })
    return refuse('Es wurde nichts gespeichert. Bitte versuchen Sie es noch einmal.', 500)
  }
}
