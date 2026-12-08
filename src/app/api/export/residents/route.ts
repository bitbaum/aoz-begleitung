import { NextResponse } from 'next/server'
import { authorizeStaff } from '@/lib/auth'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { db, resident } from '@/lib/db'
import { desc } from 'drizzle-orm'
import { residentWorldFilter } from '@/lib/simulation/world'
import { generateCSV } from '@/lib/export'
import { EXPORT_COLUMNS } from '@/lib/export/config'

export async function GET() {
  const auth = await authorizeStaff('export:read')
  if (!auth.ok) {
    return NextResponse.json(
      {
        error:
          auth.status === 401 ? 'Nicht authentifiziert' : ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS,
      },
      { status: auth.status },
    )
  }

  try {
    // The viewer's world only: an export is a list like any other.
    const data = await db.query.resident.findMany({
      where: residentWorldFilter(auth.user),
      orderBy: [desc(resident.createdAt)],
    })

    const csv = generateCSV(data as unknown as Record<string, unknown>[], EXPORT_COLUMNS.residents)

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="bewohner-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Export fehlgeschlagen' }, { status: 500 })
  }
}
