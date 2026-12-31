import { BRAND } from '@/lib/config/brand'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { ChevronDown } from 'lucide-react'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { ShowMore, shownRows } from '@/components/ui/ShowMore'
import { ActionForm } from '@/components/ui/ActionForm'
import { ClaimLinkButton } from '@/components/admin/ClaimLinkButton'
import { CopyLink } from '@/components/ui/CopyLink'
import { SheetLink } from '@/components/ui/Sheet'
import { DateInput } from '@/components/ui/DateInput'
import { requirePermission } from '@/lib/auth'
import {
  endTandemAsCoordinatorForm,
  moveTandemVolunteerForm,
  proposeTandemForm,
  saveVolunteerVetting,
  settleTandemTalkForm,
} from '@/lib/actions/tandem'
import { COMMUNITY_LANGUAGE_ENDONYMS, isCommunityLanguage } from '@/lib/config/directory'
import {
  TANDEM_OFFER_LABELS,
  TANDEM_PUBLIC_PATH,
  TANDEM_REQUIRED_CHECKS,
  TANDEM_SLOT_LABELS,
  TANDEM_VOLUNTEER_STATUS_LABELS,
  TANDEM_VOLUNTEER_TRANSITIONS,
  type TandemCheckInAnswer,
  type TandemOfferId,
  type TandemSlotId,
} from '@/lib/config/tandem'
import { getAppUrl } from '@/lib/config/app-url'
import { ATTENTION_LABELS } from '@/lib/tandem/attention-labels'
import {
  attentionOf,
  loadCoordination,
  pairName,
  type Coordination,
} from '@/lib/tandem/coordination'
import { formatDate } from '@/lib/utils/formatting'
import { formatMeetingTime } from '@/lib/utils/local-time'
import { suggestPairings, type PairingGap, type PairingReason } from '@/lib/tandem/pairing'
import { residentName } from '@/lib/utils/resident-name'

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
  OFFER: 'Wunsch und Angebot',
  TIME: 'Gemeinsame Zeit',
  AREA: 'Gleiche Gegend',
}
const GAP_LABELS: Record<PairingGap, string> = {
  NO_COMMON_TIME: 'Keine gemeinsame Zeit angegeben',
  DIFFERENT_AREA: 'Unterschiedliche Gegend',
  AREA_UNKNOWN: 'Gegend unbekannt',
  HAS_TANDEM: 'Hat schon ein Tandem',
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
function moveLabel(v: { status: string; userId: string | null }, to: string): string {
  if (to === 'ACTIVE' && v.userId) return 'Wieder aktivieren'
  if (to === 'DECLINED' && v.userId) return 'Austritt (beendet das Tandem)'
  return MOVE_LABELS[to] ?? to
}

/** Every refusal the coordination can meet, in words that say what to do. */
const REFUSALS = {
  errors: {
    CHECKS_MISSING: 'Zuerst das Erstgespräch und den Verhaltenskodex eintragen.',
    EMAIL: 'Bitte die E-Mail-Adresse prüfen.',
    EMAIL_TAKEN:
      'Mit dieser E-Mail-Adresse gibt es schon einen Zugang. Bitte eine andere eintragen.',
    ALREADY_PROPOSED: 'Für diese Anfrage läuft bereits ein Vorschlag.',
    NO_MATCH: 'Es fehlt eine gemeinsame Sprache oder ein passendes Angebot.',
    NOT_FOUND: 'Das hat sich gerade geändert. Bitte die Seite neu laden.',
  },
  fallbackError: 'Das hat nicht geklappt. Bitte noch einmal versuchen.',
}

/** The closed line of one request or volunteer; everything else is a tap away. */
function Row({ title, detail, chip }: { title: string; detail: string; chip: React.ReactNode }) {
  return (
    <summary className="sheet-row cursor-pointer list-none [&::-webkit-details-marker]:hidden">
      <span className="flex min-w-0 flex-1 flex-col items-start gap-x-3 gap-y-1.5 sm:flex-row sm:items-center">
        <span className="w-full min-w-0 flex-1">
          <span className="block font-medium leading-snug text-ui-text">{title}</span>
          <span className="block text-sm leading-snug text-ui-muted">{detail}</span>
        </span>
        {chip}
      </span>
      <ChevronDown
        className="h-4 w-4 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
        aria-hidden="true"
      />
    </summary>
  )
}

const CHECK_IN_LABELS: Record<TandemCheckInAnswer, string> = {
  GOOD: 'läuft gut',
  OKAY: 'es geht',
  TALK: 'möchte sprechen',
}
const SIDES = [
  { party: 'CLIENT', label: BRAND.clientTerm },
  { party: 'VOLUNTEER', label: 'Freiwillige*r' },
] as const

/** One pair. How it goes is on the closed line; the rest is one tap away. */
function PairRow({
  row,
  open,
  now,
}: {
  row: Coordination['tandems'][number]
  open: boolean
  now: Date
}) {
  const plan = row.plans[0]
  const upcoming = plan && plan.startsAt > now ? plan : null
  const last = row.meetings[0]?.metOn
  const wantsTalk = row.checkIns.some((c) => c.answer === 'TALK' && !c.handledAt)
  const meetings = row.meetings.length === 1 ? '1 Treffen' : `${row.meetings.length} Treffen`
  return (
    <details id={row.id} className="group scroll-mt-24" open={open || undefined}>
      <Row
        title={pairName(row)}
        detail={
          row.status === 'ACTIVE'
            ? last
              ? `${meetings}, zuletzt ${formatDate(last)}`
              : 'Noch kein Treffen notiert'
            : SIDES.map(
                ({ party, label }) =>
                  `${label}: ${(party === 'CLIENT' ? row.clientAgreedAt : row.volunteerAgreedAt) ? 'Ja' : 'offen'}`,
              ).join(' · ')
        }
        chip={
          wantsTalk ? (
            <span className="chip chip-warning">Möchte sprechen</span>
          ) : row.status === 'ACTIVE' ? null : (
            <span className="chip chip-info">Vorgeschlagen</span>
          )
        }
      />
      <div className="space-y-3 px-4 pb-5 text-sm sm:px-5">
        {row.status === 'ACTIVE' ? (
          <ul className="space-y-1 text-ui-text">
            {row.startsOn ? <li>Seit {formatDate(row.startsOn)}</li> : null}
            <li>
              Nächstes Treffen:{' '}
              {upcoming
                ? `${formatMeetingTime(upcoming.startsAt)}${upcoming.confirmedAt ? '' : ' (noch nicht bestätigt)'}`
                : 'nicht abgemacht'}
            </li>
            {row.focus ? <li>Ziel: {row.focus}</li> : null}
            {SIDES.map(({ party, label }) => {
              const answer = row.checkIns.find((c) => c.party === party)
              return answer ? (
                <li key={party}>
                  {label}: {CHECK_IN_LABELS[answer.answer]} ({formatDate(answer.createdAt)})
                </li>
              ) : null
            })}
          </ul>
        ) : null}
        <p className="text-ui-muted">
          {row.volunteer.firstName}: {row.volunteer.email}
          {row.volunteer.phone ? ` · ${row.volunteer.phone}` : ''}
          {' · '}
          <Link href={`/residents/${row.residentId}`} className="text-action hover:underline">
            {`${row.request.shownName} öffnen`}
          </Link>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {wantsTalk ? (
            <ActionForm {...REFUSALS} action={settleTandemTalkForm} fields={{ tandemId: row.id }}>
              <button type="submit" className="btn-primary min-h-[44px]">
                Gespräch geführt
              </button>
            </ActionForm>
          ) : null}
          {row.status === 'ACTIVE' ? (
            <Link href={`/tandems/${row.id}/nachrichten`} className="btn btn-outline">
              Nachrichten einsehen
            </Link>
          ) : null}
        </div>
        <details>
          <summary className="flex min-h-[44px] cursor-pointer items-center text-ui-muted">
            {row.status === 'ACTIVE' ? 'Tandem beenden' : 'Vorschlag zurückziehen'}
          </summary>
          <form action={endTandemAsCoordinatorForm}>
            <input type="hidden" name="tandemId" value={row.id} />
            <button type="submit" className="btn-outline min-h-[44px] text-status-error-text">
              Ja, beenden und beide informieren
            </button>
          </form>
        </details>
      </div>
    </details>
  )
}

/**
 * Tandem coordination (B15): vet volunteers, see explainable pair
 * suggestions, propose — the coordinator decides, both people must say yes
 * before anything is shared, and either side can end it at any time.
 */
export default async function TandemsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const viewer = await requirePermission('tandem:coordinate')
  const params = await searchParams
  const shown = shownRows(params)

  const now = new Date()
  const data = await loadCoordination(viewer)
  const { tandems } = data
  // Whoever has no proposal yet comes first, the longest wait on top.
  const isProposed = (r: (typeof data.requests)[number]) =>
    r.tandems.some((row) => row.status === 'PROPOSED')
  const requests = [...data.requests].sort((a, b) => Number(isProposed(a)) - Number(isProposed(b)))
  // Clients without a partner are the list right below; not said twice.
  const attention = attentionOf(data, now).filter((item) => item.kind !== 'FIND_PARTNER')
  const open = typeof params.open === 'string' ? params.open : null

  const running = new Map<string, number>()
  for (const row of tandems) {
    running.set(row.volunteerId, (running.get(row.volunteerId) ?? 0) + 1)
  }
  const volunteers = data.volunteers.map((v) => ({
    ...v,
    runningTandems: running.get(v.id) ?? 0,
  }))

  const requestRows = requests.slice(0, open ? undefined : shown).map((request) => {
    const proposed = isProposed(request)
    // Whoever was proposed for this request before is not proposed again.
    const tried = new Set(request.tandems.map((row) => row.volunteerId))
    const suggestions = proposed ? [] : suggestPairings(request, volunteers, tried)
    return { request, proposed, suggestions }
  })
  // Unfolded: the one asked for, else the longest wait somebody can end now.
  const unfolded =
    open ?? (requestRows.find((row) => row.suggestions.length > 0) ?? requestRows[0])?.request.id

  return (
    <PageShell>
      <PageHeader
        title="Tandems"
        description="Sie schlagen Paare vor. Erst wenn beide Ja sagen, wird etwas geteilt."
      />

      {attention.length > 0 ? (
        <section data-guide="tandem-help" className="space-y-3">
          <h2 className="text-lg font-semibold text-ui-text">Das braucht Sie</h2>
          <div className="sheet">
            {attention.map((item) => (
              <SheetLink
                key={`${item.kind}:${item.id}`}
                href={`/tandems?open=${item.id}#${item.id}`}
                title={item.name}
                detail={ATTENTION_LABELS[item.kind]}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section data-guide="tandems" className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">
          Anfragen von {BRAND.clientTermPlural}
        </h2>
        {requests.length === 0 ? (
          <EmptyState title="Keine offenen Anfragen" />
        ) : (
          <div className="sheet">
            {requestRows.map(({ request, proposed, suggestions }) => {
              return (
                <details
                  key={request.id}
                  id={request.id}
                  className="group scroll-mt-24"
                  open={request.id === unfolded || undefined}
                >
                  <Row
                    title={residentName(request.resident)}
                    detail={offers(request.wants)}
                    chip={
                      proposed ? (
                        <span className="chip chip-info">Wartet auf Antwort</span>
                      ) : suggestions.length > 0 ? (
                        <span className="chip chip-success">
                          {suggestions.length === 1
                            ? '1 Vorschlag'
                            : `${suggestions.length} Vorschläge`}
                        </span>
                      ) : null
                    }
                  />
                  <div className="space-y-3 px-4 pb-5 sm:px-5">
                    <p className="text-sm text-ui-muted">
                      {`Zeigt sich als «${request.shownName}»`} · {languages(request.languages)} ·{' '}
                      {slots(request.availability)}
                      {request.area ? ` · ${request.area}` : ''}
                    </p>
                    {request.note ? <p className="text-sm">«{request.note}»</p> : null}
                    {proposed ? (
                      <p className="text-sm text-ui-muted">
                        Ein Vorschlag läuft. Sie sehen ihn unten bei den Tandems.
                      </p>
                    ) : suggestions.length === 0 ? (
                      <p className="text-sm text-ui-muted">
                        Noch keine aktive freiwillige Person mit gemeinsamer Sprache und passendem
                        Angebot.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {suggestions.map((s) => (
                          <li
                            key={s.volunteerId}
                            data-guide="tandem-match"
                            className="tile flex flex-wrap items-center justify-between gap-3 p-4"
                          >
                            <div className="min-w-0 flex-1 basis-56 text-sm">
                              <p className="font-medium text-ui-text">{s.firstName}</p>
                              <ul className="text-ui-muted">
                                {s.reasons.map((reason) => (
                                  <li key={reason.kind}>
                                    {REASON_LABELS[reason.kind]}: {reasonValues(reason)}
                                  </li>
                                ))}
                                {s.gaps.map((gap) => (
                                  <li key={gap}>{GAP_LABELS[gap]}</li>
                                ))}
                              </ul>
                            </div>
                            <ActionForm
                              {...REFUSALS}
                              action={proposeTandemForm}
                              fields={{ requestId: request.id, volunteerId: s.volunteerId }}
                            >
                              <button type="submit" className="btn btn-outline">
                                Vorschlagen
                              </button>
                            </ActionForm>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </details>
              )
            })}
          </div>
        )}
        <ShowMore
          path="/tandems"
          params={params}
          shown={Math.min(shown, requests.length)}
          total={requests.length}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">Laufende und vorgeschlagene Tandems</h2>
        {tandems.length === 0 ? (
          <EmptyState title="Noch keine Tandems" />
        ) : (
          <div className="sheet">
            {tandems.map((row) => (
              <PairRow key={row.id} row={row} open={row.id === open} now={now} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">Freiwillige</h2>
        <div className="tile flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="min-w-0 flex-1 basis-56 text-sm text-ui-muted">
            Neue Freiwillige melden sich auf dieser Seite an. Geben Sie den Link weiter.
          </p>
          <CopyLink
            url={`${getAppUrl()}${TANDEM_PUBLIC_PATH}`}
            label="Link zur Anmeldung für Freiwillige"
          />
        </div>
        {volunteers.length === 0 ? (
          <EmptyState title="Noch keine Anmeldungen" />
        ) : (
          <div className="sheet">
            {volunteers.map((v) => (
              <details
                key={v.id}
                id={v.id}
                className="group scroll-mt-24"
                open={v.id === open || undefined}
              >
                <Row
                  title={`${v.firstName} ${v.lastName}`}
                  detail={offers(v.offers)}
                  chip={
                    v.status === 'ACTIVE' ? null : (
                      <span
                        className={`badge ${v.status === 'PAUSED' ? 'badge-ended' : 'badge-pending'}`}
                      >
                        {TANDEM_VOLUNTEER_STATUS_LABELS[v.status]}
                      </span>
                    )
                  }
                />
                <div className="space-y-4 px-4 pb-5 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="text-sm">
                      <p className="text-ui-muted">
                        {v.email}
                        {v.phone ? ` · ${v.phone}` : ''}
                      </p>
                      <p className="text-ui-muted">
                        {v.offerDetail ? `${v.offerDetail} · ` : ''}
                        {languages(v.languages)} · {slots(v.availability)}
                        {v.area ? ` · ${v.area}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {TANDEM_VOLUNTEER_TRANSITIONS[v.status].map((to) => (
                        <ActionForm
                          key={to}
                          {...REFUSALS}
                          action={moveTandemVolunteerForm}
                          fields={{ id: v.id, to }}
                        >
                          <button type="submit" className="btn btn-outline">
                            {moveLabel(v, to)}
                          </button>
                        </ActionForm>
                      ))}
                    </div>
                  </div>
                  {v.userId && v.status !== 'DECLINED' && !v.account?.lastLoginAt ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                      <p className="text-ui-muted">
                        Hat sich noch nie angemeldet. Der Link öffnet den Zugang.
                      </p>
                      <ClaimLinkButton userId={v.userId} name={`${v.firstName} ${v.lastName}`} />
                    </div>
                  ) : null}
                  {v.status === 'APPLIED' || v.status === 'VETTED' ? (
                    <ActionForm
                      {...REFUSALS}
                      action={saveVolunteerVetting}
                      fields={{ id: v.id }}
                      className="grid gap-3 md:grid-cols-3"
                    >
                      {v.userId ? null : (
                        <label className="space-y-1 text-sm md:col-span-3">
                          <span className="text-ui-muted">E-Mail (für den Zugang)</span>
                          <input
                            name="email"
                            type="email"
                            required
                            defaultValue={v.email}
                            className="input min-h-[44px] w-full"
                          />
                        </label>
                      )}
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
                              className="h-4 w-4 accent-action"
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
                    </ActionForm>
                  ) : null}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </PageShell>
  )
}
