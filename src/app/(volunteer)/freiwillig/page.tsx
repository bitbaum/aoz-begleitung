import type { Metadata } from 'next'
import Link from 'next/link'
import { and, desc, eq, gte, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { PairPanel } from '@/components/tandem/PairPanel'
import { answerTandemForm } from '@/lib/actions/tandem'
import { getCurrentVolunteer } from '@/lib/auth'
import { TANDEM_ENDED_VISIBLE_DAYS } from '@/lib/config/tandem'
import { createTranslator } from '@/lib/i18n'
import { commonGround } from '@/lib/tandem/pairing'
import { db, tandem, tandemPlan, tandemVolunteer } from '@/lib/db'
import { volunteerViewOfRequest } from '@/lib/tandem/lifecycle'
import { residentIdInWorld } from '@/lib/simulation/world'
import { memberUnreadByTandem } from '@/lib/tandem/messages'
import { languageNames, offerNames, slotNames } from '@/lib/tandem/names'

export const metadata: Metadata = { title: 'Meine Tandems' }
export const dynamic = 'force-dynamic'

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
    columns: {
      id: true,
      firstName: true,
      isSimulated: true,
      offers: true,
      languages: true,
      availability: true,
    },
  })
  if (!volunteer) return <EmptyState title="Kein Tandem-Profil mit diesem Zugang verbunden." />

  const now = new Date()
  const endedSince = new Date(now.getTime() - TANDEM_ENDED_VISIBLE_DAYS * 86_400_000)
  const tandems = await db.query.tandem.findMany({
    where: and(
      eq(tandem.volunteerId, volunteer.id),
      or(
        inArray(tandem.status, ['PROPOSED', 'ACTIVE']),
        and(isNotNull(tandem.startsOn), gte(tandem.endedAt, endedSince)),
      ),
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
      plans: { where: isNull(tandemPlan.closedAt) },
      checkIns: true,
    },
  })
  const active = tandems.filter((row) => row.status === 'ACTIVE')
  const proposed = tandems.filter((row) => row.status === 'PROPOSED')
  const ended = active.length > 0 ? [] : tandems.filter((row) => row.status === 'ENDED')
  const t = createTranslator('de')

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
      {active.map((row) => (
        <PairPanel
          key={row.id}
          t={t}
          intl="de-CH"
          side="VOLUNTEER"
          partnerName={volunteerViewOfRequest(row, row.request).shownName ?? ''}
          shared={commonGround(row.request, volunteer).offers}
          tandem={row}
          now={now}
          messages={
            <Link
              href={`/freiwillig/tandem/${row.id}`}
              className="btn-outline inline-flex min-h-[44px] items-center gap-2"
            >
              Nachrichten
              {(unread.get(row.id) ?? 0) > 0 ? (
                <span className="chip-neutral numeric">{unread.get(row.id)} neu</span>
              ) : null}
            </Link>
          }
        />
      ))}

      {proposed.map((row) => {
        const view = volunteerViewOfRequest(row, row.request)
        const common = commonGround(row.request, volunteer)
        return (
          <section key={row.id} className="card space-y-3">
            <h2 className="font-semibold text-ui-text">Neuer Vorschlag</h2>
            <p className="text-sm text-ui-text">
              <span className="font-medium">{t('tandem.matches')}</span> {offerNames(common.offers)}{' '}
              · {languageNames(common.languages)}
              {common.slots.length > 0 ? ` · ${slotNames(common.slots)}` : ''}
            </p>
            <p className="text-sm text-ui-muted">
              Möchte: {offerNames(view.wants)} · Sprachen: {languageNames(view.languages)} · Zeit:{' '}
              {slotNames(view.availability)}
            </p>
            {row.volunteerAgreedAt ? (
              <p className="text-sm text-ui-muted">
                Sie haben zugesagt. Wir warten auf die Antwort der anderen Person.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(['yes', 'no'] as const).map((answer) => (
                  <form key={answer} action={answerTandemForm}>
                    <input type="hidden" name="side" value="VOLUNTEER" />
                    <input type="hidden" name="tandemId" value={row.id} />
                    <input type="hidden" name="answer" value={answer} />
                    <button
                      type="submit"
                      className={`${answer === 'yes' ? 'btn-primary' : 'btn-outline'} min-h-[44px]`}
                    >
                      {answer === 'yes' ? 'Ja, gerne' : 'Nein, danke'}
                    </button>
                  </form>
                ))}
              </div>
            )}
          </section>
        )
      })}

      {ended.map((row) => (
        <section key={row.id} className="card space-y-1">
          <h2 className="font-semibold text-ui-text">Ihr Tandem ist zu Ende</h2>
          <p className="text-sm text-ui-muted">
            Danke für Ihre Zeit. Sobald jemand mit passenden Wünschen ein Tandem sucht, sehen Sie
            hier einen neuen Vorschlag.
          </p>
        </section>
      ))}

      {active.length + ended.length > 0 ? (
        <Link href="/freiwillig/bestaetigung" className="tap-target text-sm text-action">
          Mein Einsatz zum Ausdrucken
        </Link>
      ) : null}
    </div>
  )
}
