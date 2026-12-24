import type { Metadata } from 'next'
import Link from 'next/link'
import { desc, eq, inArray, and } from 'drizzle-orm'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { MeetingLogForm } from '@/components/tandem/TandemForms'
import { answerTandemForm, endOwnTandemForm } from '@/lib/actions/tandem'
import { getCurrentVolunteer } from '@/lib/auth'
import { db, tandem, tandemVolunteer } from '@/lib/db'
import { volunteerViewOfRequest } from '@/lib/tandem/lifecycle'
import { formatDate } from '@/lib/utils/formatting'
import { residentIdInWorld } from '@/lib/simulation/world'
import { memberUnreadByTandem } from '@/lib/tandem/messages'
import { languageNames, offerNames, slotNames } from '@/lib/tandem/names'

export const metadata: Metadata = { title: 'Meine Tandems' }
export const dynamic = 'force-dynamic'

const MEETING_ERRORS = {
  EMPTY: 'Bitte kurz notieren, was Sie gemacht haben.',
  TOO_LONG: 'Höchstens zwei kurze Zeilen — nichts über das Leben der Person.',
  INVALID: 'Bitte Datum und Notiz prüfen.',
  NOT_ACTIVE: 'Dieses Tandem läuft nicht mehr.',
  NOT_YOURS: 'Dieses Tandem gehört nicht zu Ihrem Zugang.',
  SIGNED_OUT: 'Bitte melden Sie sich erneut an.',
}

/**
 * What a volunteer sees: their own tandems and nothing else. The client side
 * goes through `volunteerViewOfRequest`, which drops name, area and note until
 * both have said yes — and never reaches the resident row at all.
 */
export default async function VolunteerHomePage() {
  const me = await getCurrentVolunteer()
  if (!me) return null
  const volunteer = await db.query.tandemVolunteer.findFirst({
    where: eq(tandemVolunteer.userId, me.id),
    columns: { id: true, firstName: true, isSimulated: true },
  })
  if (!volunteer) return <EmptyState title="Kein Tandem-Profil mit diesem Zugang verbunden." />

  const tandems = await db.query.tandem.findMany({
    where: and(
      eq(tandem.volunteerId, volunteer.id),
      inArray(tandem.status, ['PROPOSED', 'ACTIVE']),
      // Second line behind `proposeTandem`, which only pairs within one world:
      // the volunteer row's world decides which clients' tandems show here.
      residentIdInWorld(volunteer, tandem.residentId),
    ),
    orderBy: [desc(tandem.createdAt)],
    // Only the request — the client's own words. No `resident` relation here.
    with: {
      request: {
        columns: {
          shownName: true,
          wants: true,
          languages: true,
          availability: true,
          area: true,
          note: true,
        },
      },
      meetings: { orderBy: (m, { desc: d }) => [d(m.metOn)] },
    },
  })

  const unread = await memberUnreadByTandem({
    kind: 'VOLUNTEER',
    volunteerId: volunteer.id,
    userId: me.id,
    isSimulated: volunteer.isSimulated,
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hallo ${volunteer.firstName}`}
        description="Ihre Tandems. Sie können jederzeit und ohne Begründung beenden."
      />
      {tandems.length === 0 ? (
        <EmptyState
          title="Noch kein Vorschlag"
          description="Die Koordination meldet sich, sobald jemand mit passenden Wünschen ein Tandem sucht."
        />
      ) : null}
      {tandems.map((row) => {
        const view = volunteerViewOfRequest(row, row.request)
        return (
          <section key={row.id} className="card space-y-3">
            <h2 className="font-semibold text-ui-text">
              {row.status === 'ACTIVE' ? `Tandem mit ${view.shownName}` : 'Neuer Vorschlag'}
            </h2>
            <p className="text-sm text-ui-muted">
              Möchte: {offerNames(view.wants)} · Sprachen: {languageNames(view.languages)} · Zeit:{' '}
              {slotNames(view.availability)}
              {view.area ? ` · ${view.area}` : ''}
            </p>
            {view.note ? <p className="text-sm">{view.note}</p> : null}

            {row.status === 'PROPOSED' ? (
              row.volunteerAgreedAt ? (
                <p className="text-sm text-ui-muted">
                  Sie haben zugesagt. Wir warten auf die Antwort der anderen Person.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <form action={answerTandemForm}>
                    <input type="hidden" name="side" value="VOLUNTEER" />
                    <input type="hidden" name="tandemId" value={row.id} />
                    <input type="hidden" name="answer" value="yes" />
                    <button type="submit" className="btn btn-primary">
                      Ja, gerne
                    </button>
                  </form>
                  <form action={answerTandemForm}>
                    <input type="hidden" name="side" value="VOLUNTEER" />
                    <input type="hidden" name="tandemId" value={row.id} />
                    <input type="hidden" name="answer" value="no" />
                    <button type="submit" className="btn btn-outline">
                      Nein, danke
                    </button>
                  </form>
                </div>
              )
            ) : (
              <>
                <p className="text-sm text-ui-muted">
                  Seit {row.startsOn ? formatDate(row.startsOn, 'de-CH') : '—'} · erster Rückblick{' '}
                  {row.reviewOn ? formatDate(row.reviewOn, 'de-CH') : '—'}. Das erste Treffen
                  vereinbart die Koordination mit Ihnen beiden.
                </p>
                <Link
                  href={`/freiwillig/tandem/${row.id}`}
                  className="btn btn-primary min-h-[44px] inline-flex items-center gap-2"
                >
                  Nachrichten
                  {(unread.get(row.id) ?? 0) > 0 ? (
                    <span className="chip-neutral numeric">{unread.get(row.id)} neu</span>
                  ) : null}
                </Link>
                <details className="group">
                  <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-action">
                    Treffen notieren
                  </summary>
                  <MeetingLogForm
                    tandemId={row.id}
                    side="VOLUNTEER"
                    labels={{
                      metOn: 'Getroffen am',
                      note: 'Was haben Sie gemacht? (z. B. «Deutsch geübt»)',
                      noteHint: 'Zwei kurze Zeilen. Nichts über das Leben der Person.',
                      submit: 'Speichern',
                      errors: MEETING_ERRORS,
                    }}
                  />
                </details>
                {row.meetings.length > 0 ? (
                  <ul className="space-y-1 text-sm">
                    {row.meetings.map((meeting) => (
                      <li key={meeting.id} className="border-t border-ui-border pt-1">
                        <span className="numeric text-ui-muted">
                          {formatDate(meeting.metOn, 'de-CH')}
                        </span>{' '}
                        {meeting.note}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <details>
                  <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-ui-muted">
                    Tandem beenden …
                  </summary>
                  <p className="mb-2 text-sm text-ui-muted">
                    Sie müssen nichts begründen. Die Koordination sagt es der anderen Person.
                  </p>
                  <form action={endOwnTandemForm}>
                    <input type="hidden" name="side" value="VOLUNTEER" />
                    <input type="hidden" name="tandemId" value={row.id} />
                    <button type="submit" className="btn btn-outline text-status-error-text">
                      Ja, beenden
                    </button>
                  </form>
                </details>
              </>
            )}
          </section>
        )
      })}
    </div>
  )
}
