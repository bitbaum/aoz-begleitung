import { NextResponse } from 'next/server'
import { authorizeStaff } from '@/lib/auth'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { TEMPLATE_HEADINGS } from '@/lib/people-import/columns'

/** An empty list to start from, in the headings the import reads. */
export async function GET() {
  const auth = await authorizeStaff('import:write')
  if (!auth.ok) {
    return NextResponse.json(
      {
        error:
          auth.status === 401 ? 'Nicht authentifiziert' : ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS,
      },
      { status: auth.status },
    )
  }
  // The mark at the start tells Excel the alphabet; without it «ö» breaks.
  return new NextResponse(`\uFEFF${TEMPLATE_HEADINGS.join(';')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="personen.csv"',
    },
  })
}
