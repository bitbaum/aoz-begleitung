import { STAFF_INTL } from '@/lib/config/staff-language'
import type { Metadata } from 'next'
import { and, asc, eq, isNotNull } from 'drizzle-orm'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { PrintButton } from '@/components/ui/PrintButton'
import { getCurrentVolunteer } from '@/lib/auth'
import { BRAND } from '@/lib/config/brand'
import { TANDEM_VOLUNTEER_HOME } from '@/lib/config/tandem'
import { db, tandem, tandemVolunteer } from '@/lib/db'
import { formatDate } from '@/lib/utils/formatting'

export const metadata: Metadata = { title: 'Mein Einsatz' }
export const dynamic = 'force-dynamic'

/**
 * What a volunteer has given, on one sheet to print and have signed: useful
 * for a job application. It names no client.
 */
export default async function VolunteerConfirmationPage() {
  const me = await getCurrentVolunteer()
  if (!me) return null
  const volunteer = await db.query.tandemVolunteer.findFirst({
    where: eq(tandemVolunteer.userId, me.id),
    columns: { id: true, firstName: true, lastName: true },
  })
  const tandems = volunteer
    ? await db.query.tandem.findMany({
        where: and(eq(tandem.volunteerId, volunteer.id), isNotNull(tandem.startsOn)),
        orderBy: [asc(tandem.startsOn)],
        columns: { id: true, startsOn: true, endedAt: true, status: true },
        with: { meetings: { columns: { id: true } } },
      })
    : []
  if (!volunteer || tandems.length === 0) {
    return (
      <EmptyState
        title="Noch kein Einsatz"
        description="Sobald ein Tandem begonnen hat, können Sie hier eine Übersicht drucken."
      />
    )
  }
  const meetings = tandems.reduce((sum, row) => sum + row.meetings.length, 0)

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="Mein Einsatz"
          description="Zum Ausdrucken. Die Koordination unterschreibt ihn auf Wunsch."
          backHref={TANDEM_VOLUNTEER_HOME}
          actions={<PrintButton label="Drucken" />}
        />
      </div>
      <article className="card space-y-5">
        <div>
          <p className="eyebrow">{BRAND.orgName}</p>
          <h2 className="mt-1 text-xl font-semibold text-ui-text">Freiwilligeneinsatz im Tandem</h2>
        </div>
        <p className="text-ui-text">
          {volunteer.firstName} {volunteer.lastName} hat Menschen beim Ankommen in der Schweiz
          freiwillig eins zu eins begleitet.
        </p>
        <ul className="divide-y divide-ui-border">
          {tandems.map((row) => (
            <li key={row.id} className="flex flex-wrap justify-between gap-x-4 py-2 text-ui-text">
              <span>
                {formatDate(row.startsOn!, STAFF_INTL)} bis{' '}
                {row.endedAt ? formatDate(row.endedAt, STAFF_INTL) : 'heute'}
              </span>
              <span className="numeric">
                {row.meetings.length === 1 ? '1 Treffen' : `${row.meetings.length} Treffen`}
              </span>
            </li>
          ))}
        </ul>
        <p className="font-medium text-ui-text">Notierte Treffen insgesamt: {meetings}</p>
        <div className="grid gap-8 pt-10 text-sm text-ui-muted sm:grid-cols-2">
          <p className="border-t border-ui-border pt-2">Ort, Datum</p>
          <p className="border-t border-ui-border pt-2">Unterschrift {BRAND.orgName}</p>
        </div>
      </article>
    </div>
  )
}
