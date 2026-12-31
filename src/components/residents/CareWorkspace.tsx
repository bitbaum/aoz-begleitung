'use client'

import { DateInput } from '@/components/ui/DateInput'
import { useState } from 'react'

import {
  APPOINTMENT_STATUS_LABELS,
  CARE_ATTRIBUTE_CATALOG,
  CARE_LABELS,
  CARE_ROLE_LABELS,
  CARE_ROLES,
  type CareRoleId,
} from '@/lib/config/care'
import type { InterpreterNeed } from '@/lib/db'
import { INTERPRETER_LABELS, interpreterPrompt, needsInterpreter } from '@/lib/config/interpreting'
import type { CareAppointment, CareAttributeValue } from '@/lib/actions/care'
import {
  createAppointment,
  respondToAppointmentRequest,
  rescheduleAppointment,
  saveCareAttributes,
  setAppointmentStatus,
} from '@/lib/actions/care'
import { ChevronDown } from 'lucide-react'
import { formatZurichDateTime } from '@/lib/utils/local-time'
import { SATISFACTION_EMOJIS, SATISFACTION_LABELS } from '@/lib/constants'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { TextBox } from '@/components/ui/TextBox'

interface CareWorkspaceProps {
  residentId: string
  /**
   * Whether conversations with this person need an interpreter.
   *
   * Shown HERE, beside the field where a time is chosen, rather than only on
   * the profile. Medios needs roughly a day's notice, so the moment that
   * decides whether an interpreter can be there is the moment somebody picks
   * a date — a note further up the page is read after the decision, if at all.
   */
  interpreterNeed: InterpreterNeed
  attributes: CareAttributeValue[]
  appointments: CareAppointment[]
  /**
   * The seats this viewer works — and therefore the only ones rendered.
   *
   * The workspace used to map over CARE_ROLES and pass the writable set down
   * as an edit flag, so every staff member READ all four domains and merely
   * could not type in three of them. A job coach opening any client saw
   * Housing's "Schlüssel: fehlt" and Sozialarbeit's "Nächster Schritt" — notes
   * another discipline wrote about a person, on a page he opened to do a
   * different job. Leitung still receives all four here.
   */
  writableDomains: CareRoleId[]
  /** The seat whose appointment form is open on arrival. */
  addingTo?: CareRoleId
}

export function CareWorkspace({
  residentId,
  interpreterNeed,
  attributes,
  appointments,
  writableDomains,
  addingTo,
}: CareWorkspaceProps) {
  // Ordered by CARE_ROLES rather than by the caller's array, so the panels sit
  // in the same order for everyone who sees more than one.
  const domains = CARE_ROLES.filter((domain) => writableDomains.includes(domain))

  if (domains.length === 0) return null

  return (
    <div id="termine" className="card scroll-mt-24">
      <h2 className="text-lg font-semibold text-ui-text">{CARE_LABELS.workspaceTitle}</h2>
      <p className="text-sm text-ui-muted mt-1 mb-6">{CARE_LABELS.workspaceSubtitle(domains)}</p>

      <div className="space-y-6">
        {domains.map((domain) => (
          <DomainPanel
            key={domain}
            residentId={residentId}
            interpreterNeed={interpreterNeed}
            domain={domain}
            attributes={attributes.filter((item) => item.domain === domain)}
            appointments={appointments.filter((item) => item.domain === domain)}
            adding={domain === addingTo}
          />
        ))}
      </div>
    </div>
  )
}

function DomainPanel({
  residentId,
  interpreterNeed,
  domain,
  attributes,
  appointments,
  adding,
}: {
  residentId: string
  interpreterNeed: InterpreterNeed
  domain: CareRoleId
  attributes: CareAttributeValue[]
  appointments: CareAppointment[]
  adding: boolean
}) {
  const byKey = new Map(attributes.map((item) => [item.key, item.value]))
  // Requests first: they are the only ones waiting on this staff member, and
  // an ask buried under next week's calendar is an ask nobody answers.
  const requests = appointments.filter((item) => item.status === 'REQUESTED')
  const upcoming = appointments.filter((item) => item.status === 'SCHEDULED')
  const past = appointments.filter(
    (item) => item.status !== 'SCHEDULED' && item.status !== 'REQUESTED',
  )
  // Something is coming up or waiting: that domain is what the visit is about.
  const isOpen = adding || requests.length > 0 || upcoming.length > 0
  const hasContent = attributes.some((item) => item.value?.trim()) || appointments.length > 0

  return (
    // Four of these stack on the page. When every panel is a wall of empty
    // inputs, the page is ~2500px of form for a person with no care notes yet
    // — so an empty domain collapses to its heading and opens on demand,
    // while a domain with real content stays open.
    <details open={isOpen || undefined} className="group tile">
      <summary className="flex min-h-[44px] cursor-pointer select-none list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <h3 className="font-semibold text-ui-text">{CARE_ROLE_LABELS[domain]}</h3>
        <span className="flex items-center gap-2 text-xs text-ui-muted">
          {!hasContent && CARE_LABELS.domainEmpty}
          <ChevronDown
            className="w-4 h-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </span>
      </summary>
      <div className="px-4 pb-4">
        <AttributeForm residentId={residentId} domain={domain} values={byKey} />

        <div data-guide="appointments" className="mt-6">
          <h4 className="text-sm font-medium text-ui-text mb-3">{CARE_LABELS.appointments}</h4>
          {requests.length > 0 && (
            <div className="mb-4">
              <p className="eyebrow mb-2">{CARE_LABELS.requestsHeading}</p>
              <ul className="space-y-3">
                {requests.map((item) => (
                  <AppointmentRow key={item.id} item={item} canWrite />
                ))}
              </ul>
            </div>
          )}

          {upcoming.length === 0 && past.length === 0 && requests.length === 0 ? (
            <p className="text-sm text-ui-muted">{CARE_LABELS.appointmentsEmpty}</p>
          ) : (
            <ul className="space-y-3">
              {upcoming.map((item) => (
                <AppointmentRow key={item.id} item={item} canWrite />
              ))}
              {/* A past appointment is a record, not a plan: nobody re-decides
                  whether a meeting that already happened is going to happen. */}
              {past.map((item) => (
                <AppointmentRow key={item.id} item={item} canWrite={false} />
              ))}
            </ul>
          )}
          {needsInterpreter(interpreterNeed) && (
            <p className="alert-info mt-3 text-sm" role="note">
              {INTERPRETER_LABELS.leadTimeOk} {INTERPRETER_LABELS.bookingHint}
            </p>
          )}
          <AppointmentForm
            residentId={residentId}
            domain={domain}
            interpreterNeed={interpreterNeed}
            open={adding}
          />
        </div>
      </div>
    </details>
  )
}

function AttributeForm({
  residentId,
  domain,
  values,
}: {
  residentId: string
  domain: CareRoleId
  values: Map<string, string>
}) {
  return (
    <AnswerForm action={saveCareAttributes} done={CARE_LABELS.saved} className="space-y-3">
      <input type="hidden" name="residentId" value={residentId} />
      <input type="hidden" name="domain" value={domain} />
      {CARE_ATTRIBUTE_CATALOG[domain].map((def) => {
        const fieldId = `attr-${domain}-${def.key}`
        const current = values.get(def.key) || ''
        return (
          <div key={def.key}>
            <label htmlFor={fieldId} className="label">
              {def.label}
            </label>
            {def.kind === 'textarea' ? (
              <TextBox id={fieldId} name={`attr.${def.key}`} rows={2} defaultValue={current} />
            ) : def.kind === 'select' ? (
              <select
                id={fieldId}
                name={`attr.${def.key}`}
                className="input"
                defaultValue={current}
              >
                <option value="">{CARE_LABELS.unassigned}</option>
                {(def.options || []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={fieldId}
                name={`attr.${def.key}`}
                className="input"
                defaultValue={current}
              />
            )}
            {def.hint && <p className="text-xs text-ui-muted mt-1">{def.hint}</p>}
          </div>
        )
      })}
      <button type="submit" className="btn-primary min-h-[44px]">
        {CARE_LABELS.save}
      </button>
    </AnswerForm>
  )
}

function AppointmentForm({
  residentId,
  domain,
  interpreterNeed,
  open,
}: {
  residentId: string
  domain: CareRoleId
  interpreterNeed: InterpreterNeed
  open: boolean
}) {
  /**
   * The chosen time, so the interpreter warning can be about THIS appointment.
   *
   * The banner above this form is a standing fact — "this person needs
   * interpreting" — and it said the same reassuring sentence whether the
   * meeting was next month or tomorrow morning. `interpreterPrompt` existed to
   * answer the actual question and was called by nothing; its own docstring
   * says it is "a single function so the staff form, the care workspace and
   * any future surface cannot disagree", and neither surface used it.
   *
   * The failure it prevents is concrete: booking a consequential meeting
   * inside the lead time and finding out at the door that nobody can speak to
   * the person.
   */
  const [startsAtInput, setStartsAtInput] = useState('')

  const chosen = startsAtInput ? new Date(startsAtInput) : null
  const prompt = interpreterPrompt(
    interpreterNeed,
    chosen && !Number.isNaN(chosen.getTime()) ? chosen : null,
    new Date(),
  )

  return (
    <details className="mt-4" open={open || undefined}>
      <summary className="min-h-[44px] cursor-pointer text-sm font-medium text-action list-none [&::-webkit-details-marker]:hidden">
        {CARE_LABELS.appointmentAdd}
      </summary>
      <AnswerForm
        action={createAppointment}
        done={CARE_LABELS.appointmentSaved}
        resetOnDone
        onDone={() => setStartsAtInput('')}
        className="mt-3 space-y-3"
      >
        <input type="hidden" name="residentId" value={residentId} />
        <input type="hidden" name="domain" value={domain} />
        <div>
          <label htmlFor={`appt-title-${domain}`} className="label">
            {CARE_LABELS.appointmentTitle}
          </label>
          <input
            id={`appt-title-${domain}`}
            name="title"
            required
            minLength={2}
            className="input"
          />
        </div>
        <div>
          <label htmlFor={`appt-when-${domain}`} className="label">
            {CARE_LABELS.appointmentWhen}
          </label>
          <DateInput
            id={`appt-when-${domain}`}
            name="startsAt"
            type="datetime-local"
            required
            className="input"
            value={startsAtInput}
            onChange={(event) => setStartsAtInput(event.target.value)}
          />
          {/* Said where the time is picked, not buried in a profile. */}
          {prompt === 'too-late' && (
            <p className="alert-warning mt-2 text-sm" role="alert">
              {INTERPRETER_LABELS.leadTimeWarning} {INTERPRETER_LABELS.bookingHint}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`appt-where-${domain}`} className="label">
            {CARE_LABELS.appointmentWhere}
          </label>
          <input id={`appt-where-${domain}`} name="location" className="input" />
        </div>
        <div>
          <TextBox
            label={CARE_LABELS.appointmentNotes}
            id={`appt-notes-${domain}`}
            name="notes"
            rows={2}
            hint={CARE_LABELS.appointmentNotesHint}
          />
        </div>
        <button type="submit" className="btn-primary min-h-[44px]">
          {CARE_LABELS.save}
        </button>
      </AnswerForm>
    </details>
  )
}

function AppointmentRow({ item, canWrite }: { item: CareAppointment; canWrite: boolean }) {
  const isRequest = item.status === 'REQUESTED'

  return (
    <li data-guide="appointment" className="tile p-3">
      <p className="font-medium text-ui-text">{item.title}</p>
      <p className="text-sm text-ui-muted">
        {formatZurichDateTime(item.startsAt)}
        {item.location ? ` · ${item.location}` : ''}
        {/* Null on a request nobody has taken. Saying so beats a stray
            separator with nothing after it. */}
        {` · ${item.staffName ?? CARE_LABELS.requestUnclaimed}`}
        {` · ${APPOINTMENT_STATUS_LABELS[item.status]}`}
      </p>
      {item.notes && <p className="text-sm text-ui-muted mt-1 whitespace-pre-wrap">{item.notes}</p>}

      {/* What the resident asked for, in their words. Without it a coach is
          answering a time slot rather than a person. */}
      {item.residentNote && (
        <p className="text-sm text-ui-text mt-2 whitespace-pre-wrap border-l-2 border-action pl-3">
          {item.residentNote}
        </p>
      )}

      {item.staffNote && (
        <p className="text-sm text-ui-text mt-2 whitespace-pre-wrap bg-ui-subtle p-3">
          <span className="eyebrow block mb-1">{CARE_LABELS.staffNoteLabel}</span>
          {item.staffNote}
        </p>
      )}

      {canWrite && isRequest && (
        <div className="mt-3 flex flex-wrap gap-2">
          <details className="open:basis-full">
            <summary className="btn-primary inline-flex min-h-[44px] cursor-pointer items-center text-sm list-none [&::-webkit-details-marker]:hidden">
              {CARE_LABELS.accept}
            </summary>
            <AnswerForm action={respondToAppointmentRequest} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="decision" value="ACCEPT" />
              <div>
                <label htmlFor={`accept-when-${item.id}`} className="label">
                  {CARE_LABELS.newTimeLabel}
                </label>
                {/* Blank keeps the time the resident proposed. Prefilling it
                    would make "confirm what they asked for" look like a change. */}
                <DateInput
                  id={`accept-when-${item.id}`}
                  name="startsAt"
                  type="datetime-local"
                  className="input"
                />
              </div>
              <div>
                <TextBox
                  label={CARE_LABELS.staffNoteLabel}
                  id={`accept-note-${item.id}`}
                  name="staffNote"
                  multiline={false}
                />
              </div>
              <button type="submit" className="btn-primary min-h-[44px] text-sm">
                {CARE_LABELS.accept}
              </button>
            </AnswerForm>
          </details>

          <details className="open:basis-full">
            <summary className="btn-outline inline-flex min-h-[44px] cursor-pointer items-center text-sm list-none [&::-webkit-details-marker]:hidden">
              {CARE_LABELS.decline}
            </summary>
            <AnswerForm action={respondToAppointmentRequest} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="decision" value="DECLINE" />
              <div>
                {/* Required: the resident reads this sentence, and a refusal
                    with no reason is the thing this product keeps promising
                    not to do. */}
                <TextBox
                  label={CARE_LABELS.staffNoteLabel}
                  id={`decline-note-${item.id}`}
                  name="staffNote"
                  required
                  inputProps={{ minLength: 3 }}
                  multiline={false}
                />
              </div>
              <button type="submit" className="btn-danger min-h-[44px] text-sm">
                {CARE_LABELS.decline}
              </button>
            </AnswerForm>
          </details>
        </div>
      )}
      {canWrite && item.status === 'SCHEDULED' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {/* Closing the appointment is where a check-in belongs: it is the one
              moment staff have actually spoken with the person. The scale used
              to sit on the client page permanently, so a score could be
              recorded for someone nobody had talked to. */}
          <details className="open:basis-full">
            <summary className="btn-primary inline-flex min-h-[44px] cursor-pointer items-center text-sm list-none [&::-webkit-details-marker]:hidden">
              {CARE_LABELS.markDone}
            </summary>
            <AnswerForm action={setAppointmentStatus} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="status" value="COMPLETED" />

              <fieldset>
                <legend className="label">{CARE_LABELS.checkInLegend}</legend>
                <p className="text-xs text-ui-muted mb-2">{CARE_LABELS.checkInHint}</p>
                <div className="flex flex-wrap gap-2">
                  {SATISFACTION_EMOJIS.map((emoji, index) => {
                    const value = index + 1
                    const inputId = `checkin-${item.id}-${value}`
                    return (
                      <label key={value} htmlFor={inputId} className="cursor-pointer">
                        <input
                          type="radio"
                          id={inputId}
                          name="overallSatisfaction"
                          value={value}
                          className="sr-only peer"
                        />
                        <span
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-ui-border text-2xl peer-checked:border-action peer-checked:bg-action/8 peer-focus-visible:outline peer-focus-visible:outline-2"
                          title={SATISFACTION_LABELS[index]}
                        >
                          <span aria-hidden="true">{emoji}</span>
                          <span className="sr-only">{SATISFACTION_LABELS[index]}</span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>

              <div>
                <TextBox
                  label={CARE_LABELS.checkInConcerns}
                  id={`checkin-concerns-${item.id}`}
                  name="concerns"
                  rows={2}
                  hint={CARE_LABELS.appointmentNotesHint}
                />
              </div>

              <button type="submit" className="btn-primary min-h-[44px] text-sm">
                {CARE_LABELS.completeSubmit}
              </button>
            </AnswerForm>
          </details>

          <details className="open:basis-full">
            <summary className="btn-outline inline-flex min-h-[44px] cursor-pointer items-center text-sm list-none [&::-webkit-details-marker]:hidden">
              {CARE_LABELS.reschedule}
            </summary>
            {/* Moving a meeting used to mean cancelling it and creating another
                one. The resident's card did not say "moved to Tuesday" — it
                said the meeting was called off, then a different one appeared. */}
            <AnswerForm action={rescheduleAppointment} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={item.id} />
              <div>
                <label htmlFor={`move-when-${item.id}`} className="label">
                  {CARE_LABELS.newTimeLabel}
                </label>
                <DateInput
                  id={`move-when-${item.id}`}
                  name="startsAt"
                  type="datetime-local"
                  required
                  className="input"
                />
              </div>
              <div>
                <TextBox
                  label={CARE_LABELS.staffNoteLabel}
                  id={`move-note-${item.id}`}
                  name="staffNote"
                  multiline={false}
                />
              </div>
              <button type="submit" className="btn-primary min-h-[44px] text-sm">
                {CARE_LABELS.reschedule}
              </button>
            </AnswerForm>
          </details>

          <AnswerForm action={setAppointmentStatus}>
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="status" value="CANCELLED" />
            <button type="submit" className="btn-ghost min-h-[44px] text-sm">
              {CARE_LABELS.markCancel}
            </button>
          </AnswerForm>
        </div>
      )}
    </li>
  )
}
