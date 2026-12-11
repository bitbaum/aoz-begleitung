import type { Metadata } from 'next'
import Link from 'next/link'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { DateInput } from '@/components/ui/DateInput'
import { requirePermission } from '@/lib/auth'
import {
  endTandemAsCoordinatorForm,
  moveTandemVolunteerForm,
  proposeTandemForm,
  saveVolunteerVetting,
} from '@/lib/actions/tandem'
import { COMMUNITY_LANGUAGE_ENDONYMS, isCommunityLanguage } from '@/lib/config/directory'
import {
  TANDEM_OFFER_LABELS,
  TANDEM_PUBLIC_PATH,
  TANDEM_REQUIRED_CHECKS,
  TANDEM_SLOT_LABELS,
  TANDEM_VOLUNTEER_STATUS_LABELS,
  TANDEM_VOLUNTEER_TRANSITIONS,
  type TandemOfferId,
  type TandemSlotId,
} from '@/lib/config/tandem'
import { db, tandem, tandemRequest, tandemVolunteer } from '@/lib/db'
import { suggestPairings, type PairingGap, type PairingReason } from '@/lib/tandem/pairing'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { residentIdInWorld, volunteerWorldFilter } from '@/lib/simulation/world'

export const metadata: Metadata = { title: 'Tandems' }
export const dynamic = 'force-dynamic'

const offers = (ids: string[]) =>
  ids.map((id) => TANDEM_OFFER_LABELS[id as TandemOfferId] ?? id).join(', ')
const slots = (ids: string[]) =>
  ids.map((id) => TANDEM_SLOT_LABELS[id as TandemSlotId] ?? id).join(', ')
const languages = (ids: string[]) =>
  ids.map((c) => (isCommunityLanguage(c) ? COMMUNITY_LANGUAGE_ENDONYMS[c] : c)).join(', ')

const REASON_LABELS: Record<PairingReason['kind'], string> = {
  LANGUAGE: 'Gemeinsame Sprache',
  OFFER: 'Wunsch ↔ Angebot',
  TIME: 'Gemeinsame Zeit',
  AREA: 'Gleiche Gegend',
}
const GAP_LABELS: Record<PairingGap, string> = {
  NO_COMMON_TIME: 'Keine gemeinsame Zeit angegeben',
  DIFFERENT_AREA: 'Unterschiedliche Gegend',
  AREA_UNKNOWN: 'Gegend unbekannt',
}
function reasonValues(reason: PairingReason): string {
  if (reason.kind === 'LANGUAGE') return languages(reason.values)
  if (reason.kind === 'OFFER') return offers(reason.values)
  if (reason.kind === 'TIME') return slots(reason.values)
  return reason.values.join(', ')
}

const MOVE_LABELS: Record<string, string> = {
  VETTED: 'Als geprüft markieren',
  ACTIVE: 'Aktivieren (Zugang per E-Mail)',
  PAUSED: 'Pausieren',
  DECLINED: 'Nicht aufnehmen',
}

/**
 * Tandem coordination (B15): vet volunteers, see explainable pair
 * suggestions, propose — the coordinator decides, both people must say yes
 * before anything is shared, and either side can end it at any time.
 */
export default async function TandemsPage() {
  const viewer = await requirePermission('tandem:coordinate')

  // Two worlds: volunteers carry their own flag; requests and tandems belong
  // to their client's world. So suggestions only ever pair within one world.
  const [volunteers, requests, tandems] = await Promise.all([
    db.query.tandemVolunteer.findMany({
      where: and(
        inArray(tandemVolunteer.status, ['APPLIED', 'VETTED', 'ACTIVE', 'PAUSED']),
        volunteerWorldFilter(viewer),
      ),
      orderBy: [desc(tandemVolunteer.createdAt)],
    }),
    db.query.tandemRequest.findMany({
      where: and(
        eq(tandemRequest.status, 'OPEN'),
        residentIdInWorld(viewer, tandemRequest.residentId),
      ),
      orderBy: [desc(tandemRequest.createdAt)],
      with: { resident: { columns: RESIDENT_NAME_SELECT } },
    }),
    db.query.tandem.findMany({
      where: and(
        inArray(tandem.status, ['PROPOSED', 'ACTIVE']),
        residentIdInWorld(viewer, tandem.residentId),
      ),
      orderBy: [desc(tandem.createdAt)],
      with: {
        volunteer: { columns: { firstName: true, lastName: true } },
        request: { columns: { shownName: true } },
      },
    }),
  ])

  const busyByRequest = new Map<string, Set<string>>()
  for (const row of tandems) {
    const set = busyByRequest.get(row.requestId) ?? new Set<string>()
    set.add(row.volunteerId)
    busyByRequest.set(row.requestId, set)
  }

  return (
    <PageShell>
      <PageHeader
        title="Tandems"
        description={`Freiwillige melden sich unter ${TANDEM_PUBLIC_PATH} an. Prüfen, Paare vorschlagen — beide sagen Ja, bevor etwas geteilt wird.`}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">Anfragen von Klient*innen</h2>
        {requests.length === 0 ? (
          <EmptyState title="Keine offenen Anfragen" />
        ) : (
          requests.map((request) => {
            const suggestions = suggestPairings(
              request,
              volunteers,
              busyByRequest.get(request.id) ?? new Set(),
            )
            return (
              <div key={request.id} className="card space-y-2">
                <p className="font-medium text-ui-text">
                  {residentName(request.resident)}{' '}
                  <span className="text-sm text-ui-muted">
                    (zeigt sich als «{request.shownName}»)
                  </span>
                </p>
                <p className="text-sm text-ui-muted">
                  Möchte: {offers(request.wants)} · Sprachen: {languages(request.languages)} · Zeit:{' '}
                  {slots(request.availability)}
                  {request.area ? ` · ${request.area}` : ''}
                </p>
                {suggestions.length === 0 ? (
                  <p className="text-sm text-ui-muted">
                    Noch keine aktive freiwillige Person mit gemeinsamer Sprache und passendem
                    Angebot.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {suggestions.map((s) => (
                      <li
                        key={s.volunteerId}
                        className="flex flex-wrap items-start justify-between gap-3 border-t border-ui-border pt-2"
                      >
                        <div className="text-sm">
                          <p className="font-medium text-ui-text">{s.firstName}</p>
                          <ul className="text-ui-muted">
                            {s.reasons.map((reason) => (
                              <li key={reason.kind}>
                                {REASON_LABELS[reason.kind]}: {reasonValues(reason)}
                              </li>
                            ))}
                            {s.gaps.map((gap) => (
                              <li key={gap} className="text-status-warning-text">
                                {GAP_LABELS[gap]}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <form action={proposeTandemForm}>
                          <input type="hidden" name="requestId" value={request.id} />
                          <input type="hidden" name="volunteerId" value={s.volunteerId} />
                          <button type="submit" className="btn btn-outline">
                            Vorschlagen
                          </button>
                        </form>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">Laufende und vorgeschlagene Tandems</h2>
        {tandems.length === 0 ? (
          <EmptyState title="Noch keine Tandems" />
        ) : (
          tandems.map((row) => (
            <div key={row.id} className="card flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm">
                <p className="font-medium text-ui-text">
                  {row.request.shownName} ↔ {row.volunteer.firstName} {row.volunteer.lastName}
                </p>
                <p className="text-ui-muted">
                  {row.status === 'ACTIVE'
                    ? `Läuft seit ${row.startsOn ?? '—'} · Rückblick ${row.reviewOn ?? '—'}`
                    : `Vorgeschlagen · Klient*in ${row.clientAgreedAt ? 'Ja' : 'offen'} · Freiwillige*r ${row.volunteerAgreedAt ? 'Ja' : 'offen'}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {row.status === 'ACTIVE' ? (
                  <Link href={`/tandems/${row.id}/nachrichten`} className="btn btn-outline">
                    Nachrichten einsehen
                  </Link>
                ) : null}
                <form action={endTandemAsCoordinatorForm}>
                  <input type="hidden" name="tandemId" value={row.id} />
                  <button type="submit" className="btn btn-ghost">
                    Beenden
                  </button>
                </form>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">Freiwillige</h2>
        {volunteers.length === 0 ? (
          <EmptyState title="Noch keine Anmeldungen" />
        ) : (
          volunteers.map((v) => (
            <div key={v.id} className="card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="text-sm">
                  <p className="font-medium text-ui-text">
                    {v.firstName} {v.lastName}{' '}
                    <span className="badge badge-info ms-1">
                      {TANDEM_VOLUNTEER_STATUS_LABELS[v.status]}
                    </span>
                  </p>
                  <p className="text-ui-muted">
                    {v.email}
                    {v.phone ? ` · ${v.phone}` : ''}
                  </p>
                  <p className="text-ui-muted">
                    Bietet: {offers(v.offers)}
                    {v.offerDetail ? ` (${v.offerDetail})` : ''} · Sprachen:{' '}
                    {languages(v.languages)} · Zeit: {slots(v.availability)}
                    {v.area ? ` · ${v.area}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {TANDEM_VOLUNTEER_TRANSITIONS[v.status].map((to) => (
                    <form key={to} action={moveTandemVolunteerForm}>
                      <input type="hidden" name="id" value={v.id} />
                      <input type="hidden" name="to" value={to} />
                      <button type="submit" className="btn btn-outline">
                        {MOVE_LABELS[to] ?? to}
                      </button>
                    </form>
                  ))}
                </div>
              </div>
              {v.status === 'APPLIED' || v.status === 'VETTED' ? (
                <form action={saveVolunteerVetting} className="grid gap-3 md:grid-cols-3">
                  <input type="hidden" name="id" value={v.id} />
                  <label className="space-y-1 text-sm">
                    <span className="text-ui-muted">Erstgespräch am</span>
                    <DateInput
                      name="introTalkOn"
                      type="date"
                      defaultValue={v.introTalkOn ?? ''}
                      className="input"
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-ui-muted">Verhaltenskodex unterschrieben am</span>
                    <DateInput
                      name="codeOfConductSignedOn"
                      type="date"
                      defaultValue={v.codeOfConductSignedOn ?? ''}
                      className="input"
                    />
                  </label>
                  <fieldset className="space-y-1 text-sm">
                    <legend className="text-ui-muted">Erledigt</legend>
                    {TANDEM_REQUIRED_CHECKS.map((check) => (
                      <label key={check.id} className="flex min-h-[44px] items-center gap-2">
                        <input
                          type="checkbox"
                          name="checksDone"
                          value={check.id}
                          defaultChecked={v.checksDone.includes(check.id)}
                          className="h-4 w-4 accent-brand-primary"
                        />
                        {check.label}
                      </label>
                    ))}
                  </fieldset>
                  <div className="md:col-span-3">
                    <button type="submit" className="btn btn-outline">
                      Prüfschritte speichern
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          ))
        )}
      </section>
    </PageShell>
  )
}
