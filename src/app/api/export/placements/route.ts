import { NextResponse } from 'next/server'
import { authorizeStaff } from '@/lib/auth'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { db, placement } from '@/lib/db'
import { desc } from 'drizzle-orm'
import { residentIdInWorld } from '@/lib/simulation/world'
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
    const data = await db.query.placement.findMany({
      where: residentIdInWorld(auth.user, placement.residentId),
      orderBy: [desc(placement.startDate)],
    })

    const csv = generateCSV(data as unknown as Record<string, unknown>[], EXPORT_COLUMNS.placements)

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="platzierungen-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Export fehlgeschlagen' }, { status: 500 })
  }
}
