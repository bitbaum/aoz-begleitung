import { ChevronDown } from 'lucide-react'
import { notFound } from 'next/navigation'
import {
  GROWTH_WORDS,
  results,
  type CallOutcome,
  type GrowthToday,
  type Interview,
  type MailDraft,
  type Stage,
} from '@bitbaum/adminkit/growth'
import { CallGuide, CustomerPath, WhatTheySaid } from '@bitbaum/adminkit/growth/react'
import { CopyLink } from '@/components/ui/CopyLink'
import { SectionHeader } from '@/components/ui/Page'
import { logCall, markProspect } from '@/lib/actions/growth'
import { createPresentationLink } from '@/lib/actions/office'
import type { AuthUser } from '@/lib/auth'
import { callGuide, customerPath, GUIDE_WORDS } from '@/lib/config/call-guide'
import { BRAND } from '@/lib/config/brand'
import { demoAnswers, demoDoor, loadGrowth, type Known } from '@/lib/office/growth'
import { isSeller } from '@/lib/office/seller'
import { DEMO_ANSWER_LABELS } from '@/lib/simulation/demo-answers'
import { personaByKey } from '@/lib/simulation/personas'
import { formatDate } from '@/lib/utils'
import { formatMeetingTime } from '@/lib/utils/local-time'
import { GrowthConversation } from './GrowthConversation'
import { GrowthPersonForm } from './GrowthPersonForm'
import { GrowthRemove } from './GrowthRemove'
import { LetterForm } from './LetterForm'
import { ProspectForm } from './ProspectForm'

type View = GrowthToday['views'][number]

const STAGE_LABELS: Record<Stage, string> = {
  new: 'Noch nicht angeschrieben',
  contacted: 'Angeschrieben',
  replied: 'Hat geantwortet',
  meeting: 'Gespräch',
  pilot: 'Pilot',
  customer: 'Kundschaft',
  closed: 'Abgeschlossen',
}

/** What can be noted next, by where the conversation stands. */
const NEXT_MARKS: Record<Stage, readonly { kind: string; label: string }[]> = {
  new: [{ kind: 'closed', label: 'Nicht weiterverfolgen' }],
  contacted: [
    { kind: 'replied', label: 'Hat geantwortet' },
    { kind: 'snoozed', label: 'In 30 Tagen wieder' },
    { kind: 'closed', label: 'Nicht weiterverfolgen' },
  ],
  replied: [
    { kind: 'meeting', label: 'Gespräch vereinbart' },
    { kind: 'closed', label: 'Abgesagt' },
  ],
  meeting: [
    { kind: 'pilot', label: 'Pilot vereinbart' },
    { kind: 'closed', label: 'Abgesagt' },
  ],
  pilot: [
    { kind: 'customer', label: 'Hat unterschrieben' },
    { kind: 'closed', label: 'Abgesagt' },
  ],
  customer: [],
  closed: [{ kind: 'reopened', label: 'Wieder aufnehmen' }],
}

function whatIsNext({ next, state }: View): string | null {
  if (state.meetingOn) return `Termin ${formatMeetingTime(new Date(state.meetingOn))}`
  if (next.kind === 'write') return 'Nachricht liegt bereit'
  if (next.kind === 'wait') return `Nächste Nachricht am ${formatDate(new Date(next.due))}`
  if (next.why === 'snoozed') return 'Ruht für einen Monat'
  if (next.why === 'done') return 'Alle Nachrichten verschickt'
  return null
}

function Mark({
  id,
  kind,
  label,
  step,
}: {
  id: string
  kind: string
  label: string
  step?: number
}) {
  return (
    <form action={markProspect}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      {step === undefined ? null : <input type="hidden" name="step" value={step} />}
      <button type="submit" className="btn-ghost">
        {label}
      </button>
    </form>
  )
}

function Row({
  view,
  open,
  caller,
  promised,
  said,
  known,
  interviews,
  site,
}: {
  view: View
  open: boolean
  caller: string
  /** The mail promised on the last call and not sent yet. */
  promised?: MailDraft
  said: readonly string[]
  /** Somebody the seller knows: a conversation instead of a phone guide. */
  known?: Known
  interviews: readonly Interview[]
  site: string
}) {
  const { prospect, state, next } = view
  const draft = promised ?? view.draft
  const step = promised ? state.touches.length : next.kind === 'write' ? next.step : null
  const person = state.name ?? prospect.contact.name
  const line = [
    person ? prospect.contact.role : null,
    interviews.length > 0 ? 'Gespräch geführt' : STAGE_LABELS[state.stage],
    promised
      ? known
        ? 'Dank liegt bereit'
        : 'Versprochene E-Mail liegt bereit'
      : whatIsNext(view),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <li id={['p', prospect.id].join('-')} className="scroll-mt-24">
      <details open={open} className="group">
        <summary className="sheet-row cursor-pointer list-none">
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-ui-text">
              {person ?? prospect.contact.role}
            </span>
            <span className="block text-sm text-ui-muted">{line}</span>
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-5 px-4 pb-5">
          {prospect.why ? <p className="text-sm text-ui-muted">{prospect.why}</p> : null}
          {promised && !known ? (
            <p className="font-medium text-ui-text">Am Telefon versprochen: diese E-Mail</p>
          ) : null}
          {step !== null && draft ? (
            <LetterForm
              key={`${step}-${draft.subject}`}
              id={prospect.id}
              step={step}
              organisation={person ?? prospect.organisation}
              to={state.email ?? prospect.contact.email ?? ''}
              subject={draft.subject}
              body={draft.body}
            />
          ) : null}
          {state.touches.length > 0 ? (
            <ul className="text-sm text-ui-muted">
              {state.touches.map((touch) => (
                <li key={touch.at}>
                  Nachricht {touch.step + 1} am {formatDate(new Date(touch.at))}
                </li>
              ))}
            </ul>
          ) : null}
          {state.calls.length > 0 ? (
            <ul className="text-sm text-ui-muted">
              {state.calls.map((call, index) => (
                <li key={call.at}>
                  {[
                    `Anruf am ${formatDate(new Date(call.at))}`,
                    GROWTH_WORDS.de.outcomes[call.outcome as CallOutcome],
                    said[index],
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </li>
              ))}
            </ul>
          ) : null}
          {known && state.stage !== 'closed' ? (
            <GrowthConversation
              id={prospect.id}
              known={known}
              state={state}
              interviews={interviews}
              site={site}
            />
          ) : null}
          {known || state.stage === 'closed' || state.stage === 'customer' ? null : (
            <details className="group/call border-t border-ui-border pt-3">
              <summary className="btn-outline w-fit cursor-pointer list-none">Anrufen</summary>
              <div className="pt-4">
                <CallGuide
                  key={state.calls.length}
                  guide={callGuide(caller, state.name ?? prospect.contact.name)}
                  save={logCall}
                  id={prospect.id}
                  lang="de"
                  words={GUIDE_WORDS}
                />
              </div>
            </details>
          )}
          <div className="flex flex-wrap gap-2 border-t border-ui-border pt-3">
            {step === null ? null : (
              <Mark id={prospect.id} kind="sent" step={step} label="Habe ich selbst verschickt" />
            )}
            {NEXT_MARKS[state.stage].map((mark) => (
              <Mark key={mark.kind} id={prospect.id} {...mark} />
            ))}
            {known ? (
              <GrowthRemove id={prospect.id} name={person ?? prospect.contact.role} />
            ) : null}
            {known || state.stage === 'closed' ? null : (
              <form action={createPresentationLink}>
                <input type="hidden" name="recipient" value={prospect.organisation} />
                <input type="hidden" name="presentation" value="leitung" />
                <button type="submit" className="btn-ghost">
                  Persönliche Präsentation erstellen
                </button>
              </form>
            )}
          </div>
        </div>
      </details>
    </li>
  )
}

/** Who to write to today, the way in to pass on, and what came of it. Only for whoever sells the product. */
export async function GrowthScreen({
  viewer,
  notice,
  open,
}: {
  viewer: AuthUser
  notice?: string | string[]
  /** The organisation somebody was just working on. */
  open?: string | string[]
}) {
  if (!(await isSeller(viewer))) notFound()
  const [{ views, organisations, promised, said, known, interviews, talks }, answers] =
    await Promise.all([loadGrowth(viewer), demoAnswers()])
  const door = demoDoor()
  // What was promised comes first, then a meeting, then a letter that is due.
  const urgency = (view: View) =>
    promised.has(view.prospect.id)
      ? 0
      : view.state.meetingOn
        ? 1
        : view.next.kind === 'write'
          ? 2
          : view.state.stage === 'closed'
            ? 4
            : 3
  const groups = organisations
    .map((group) => ({
      ...group,
      people: [...group.people].sort((a, b) => urgency(a) - urgency(b)),
    }))
    .sort((a, b) => urgency(a.people[0]) - urgency(b.people[0]))
  const first = groups[0]?.people.find((view) => urgency(view) < 3)
  const row = (view: View) => (
    <Row
      key={view.prospect.id}
      view={view}
      open={view.prospect.id === (open ?? first?.prospect.id)}
      caller={viewer.name}
      promised={promised.get(view.prospect.id)}
      said={said.get(view.prospect.id) ?? []}
      known={known.get(view.prospect.id)}
      interviews={interviews.get(view.prospect.id) ?? []}
      site={door.site}
    />
  )
  const invitation = `${door.site}\nPasswort: ${door.password ?? ''}`
  const counts = results(views.map((view) => view.state))
  const funnel = [
    { label: 'Angeschrieben', value: counts.contacted },
    { label: 'Geantwortet', value: counts.replied },
    { label: 'Gespräche', value: counts.meetings },
    { label: 'Piloten', value: counts.pilots },
    { label: 'Kundschaft', value: counts.customers },
  ]

  return (
    <div className="space-y-10">
      {notice === 'sent' ? (
        <p role="status" className="alert-success p-3">
          Verschickt. Antworten kommen direkt zu Ihnen.
        </p>
      ) : null}

      {notice === 'called' ? (
        <p role="status" className="alert-success p-3">
          Anruf festgehalten.
        </p>
      ) : null}

      {notice === 'talked' ? (
        <p role="status" className="alert-success p-3">
          Festgehalten. Der Dank liegt bereit.
        </p>
      ) : null}

      <section className="space-y-6">
        <SectionHeader
          title="Menschen und Organisationen"
          description="Mit wem Sie sprechen, was als Nächstes kommt und was dabei herauskam. Geschrieben wird immer nur an eine Person."
        />
        <details className="sheet group">
          <summary className="sheet-row cursor-pointer list-none font-medium text-ui-text">
            <span className="flex-1">Person hinzufügen, die Sie kennen</span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <GrowthPersonForm organisation={BRAND.orgName} />
        </details>
        {groups.map((group) => (
          <section key={group.organisation} className="space-y-2">
            <h3 className="font-semibold text-ui-text">
              {group.organisation}
              <span className="font-normal text-ui-muted"> · {STAGE_LABELS[group.stage]}</span>
            </h3>
            <ul className="sheet">{group.people.map(row)}</ul>
          </section>
        ))}
      </section>

      {talks.length > 0 ? (
        <section className="space-y-3">
          <SectionHeader
            title="Was die Leute sagen"
            description="Alle Gespräche nach Frage. Sagen mehrere dasselbe, ist es das Nächste, was gebaut wird."
          />
          <WhatTheySaid said={talks} lang="de" />
        </section>
      ) : null}

      {door.password ? (
        <section className="card space-y-3">
          <h2 className="text-lg font-semibold text-ui-text">Demo weitergeben</h2>
          <p className="text-sm text-ui-muted">
            Mehr braucht niemand, um alles auszuprobieren. Alle Personen darin sind erfunden.
          </p>
          <p className="whitespace-pre-line text-ui-text">{invitation}</p>
          <CopyLink url={invitation} label="Adresse und Passwort kopieren" text="Kopieren" />
        </section>
      ) : null}

      {answers.length > 0 ? (
        <section className="space-y-3">
          <SectionHeader
            title="Antworten aus der Demo"
            description="Am Ende des Rundgangs: Würde Ihnen das im Alltag helfen? Ohne Namen."
          />
          <ul className="sheet">
            {answers.map((row) => (
              <li key={row.id} className="sheet-row">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ui-text">
                    {DEMO_ANSWER_LABELS[row.answer] ?? row.answer}
                  </span>
                  {row.text ? <span className="block text-ui-text">{row.text}</span> : null}
                  <span className="block text-sm text-ui-muted">
                    {personaByKey(row.role)?.label ?? row.role} · {formatDate(row.at)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <details className="sheet group">
        <summary className="sheet-row cursor-pointer list-none font-medium text-ui-text">
          <span className="flex-1">Was die Kundschaft bekommt und sieht</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="px-4 pb-5">
          <CustomerPath
            steps={customerPath({
              ...door,
              name: 'Frau Beispiel',
              sender: viewer.name,
              presentation: null,
            })}
            lang="de"
            words={GUIDE_WORDS}
          />
        </div>
      </details>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">Bisher</h2>
        <dl className="card grid grid-cols-2 gap-5 sm:grid-cols-5">
          {funnel.map((item) => (
            <div key={item.label}>
              <dd className="text-2xl font-semibold tabular-nums text-ui-text">{item.value}</dd>
              <dt className="text-sm text-ui-muted">{item.label}</dt>
            </div>
          ))}
        </dl>
      </section>

      <details className="sheet group">
        <summary className="sheet-row cursor-pointer list-none font-medium text-ui-text">
          <span className="flex-1">Weitere Organisation hinzufügen</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <ProspectForm />
      </details>
    </div>
  )
}
