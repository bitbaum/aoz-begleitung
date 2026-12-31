'use client'

import { DateInput } from '@/components/ui/DateInput'
import { useActionState, useState, useTransition } from 'react'

import {
  deleteClientFact,
  saveHealthContact,
  saveInsurance,
  saveLegalContact,
  savePermit,
  type ClientFactFormState,
} from '@/lib/actions/client-facts'
import { PERMIT_TYPES } from '@/lib/validation/client-facts'
import { renewalState } from '@/lib/client-facts/policy'
import { TextBox } from '@/components/ui/TextBox'
import { useLocale, useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import { residentFieldErrors } from '@/lib/i18n/server-errors'

/**
 * Meine Unterlagen.
 *
 * The `<form>` lives INSIDE this component, which owns every value, so a
 * returned error leaves the store alone and the person fixes one field. Put
 * the form in the page instead and a rejected save unmounts the route and
 * takes an insurance number copied off a card with it — this repo has shipped
 * that once already.
 */

interface FactLabels {
  title: string
  intro: string
  privacy: string
  statusPending: string
  statusConfirmed: string
  statusRejected: string
  confirmMeaning: string
  staffNote: string
  add: string
  edit: string
  remove: string
  save: string
  cancel: string
  saved: string
  insurance: string
  insuranceEmpty: string
  insurerName: string
  policyNumber: string
  validUntil: string
  validUntilHint: string
  healthContacts: string
  healthContactsEmpty: string
  healthContactsHint: string
  contactName: string
  contactProfession: string
  contactProfessionHint: string
  contactPhone: string
  contactAddress: string
  contactNote: string
  // F4: legal contacts
  legalContacts: string
  legalContactsEmpty: string
  legalContactsHint: string
  legalRole: string
  legalRoleHint: string
  legalOrganisation: string
  contactEmail: string
  legalNoteHint: string
  permit: string
  permitHint: string
  permitEmpty: string
  permitType: string
  renewalDue: string
  renewalExpired: string
  renewalNone: string
  permitTypes: Record<string, string>
  // S4: pick from the directory instead of typing
  directoryPick: string
  directoryNone: string
  directoryHint: string
}

/** S4: a directory entry the client may pick for a fact. Public fields only. */
export interface DirectoryOption {
  id: string
  name: string
  kindLabel: string
  phone: string | null
  address: string | null
}

interface InsuranceRow {
  id: string
  insurerName: string
  policyNumber: string | null
  validUntil: string | null
  status: string
  staffNote: string | null
}

interface ContactRow {
  id: string
  name: string
  profession: string
  phone: string | null
  address: string | null
  note: string | null
  status: string
  staffNote: string | null
}

interface LegalContactRow {
  id: string
  name: string
  organisation: string | null
  role: string
  phone: string | null
  email: string | null
  note: string | null
  status: string
  staffNote: string | null
}

interface PermitRow {
  id: string
  type: string
  validUntil: string | null
  status: string
  staffNote: string | null
}

interface Props {
  locale: string
  labels: FactLabels
  insurances: InsuranceRow[]
  contacts: ContactRow[]
  legalContacts?: LegalContactRow[]
  permit: PermitRow | null
  /** S4: health practices and insurers from the directory, already translated. */
  healthOptions?: DirectoryOption[]
  insurerOptions?: DirectoryOption[]
  /** F4: legal advice offices from the directory. */
  legalOptions?: DirectoryOption[]
}

const EMPTY: ClientFactFormState = {}

type Save = (state: ClientFactFormState, data: FormData) => Promise<ClientFactFormState>

/** A save that folds its form away once it went through: an open form reads as "not saved". */
function closing(save: Save, close: () => void): Save {
  return async (state, data) => {
    const next = await save(state, data)
    if (next.ok) close()
    return next
  }
}

/** Said once after a save, where the form was. */
function Saved({ show, label }: { show: boolean; label: string }) {
  if (!show) return null
  return (
    <p role="status" className="mt-3 text-sm text-status-success-text">
      {label}
    </p>
  )
}

/**
 * Taking an entry away asks once more: the insurance number or the lawyer's
 * phone was typed off a card, and one slip of the thumb must not cost it.
 */
function RemoveFact({
  kind,
  id,
  labels,
}: {
  kind: Parameters<typeof deleteClientFact>[0]
  id: string
  labels: FactLabels
}) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  if (!asking) {
    return (
      <button
        type="button"
        className="btn-ghost min-h-[44px] text-status-error-text"
        onClick={() => setAsking(true)}
      >
        {labels.remove}
      </button>
    )
  }
  return (
    <div className="flex flex-col items-end gap-1" role="group" aria-label={labels.remove}>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-danger min-h-[44px]"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await deleteClientFact(kind, id)
              if (result.ok === false) setError(result.error)
            })
          }
        >
          {labels.remove}
        </button>
        <button type="button" className="btn-ghost min-h-[44px]" onClick={() => setAsking(false)}>
          {labels.cancel}
        </button>
      </div>
      <ActionError message={error} />
    </div>
  )
}

function StatusChip({ status, labels }: { status: string; labels: FactLabels }) {
  const text =
    status === 'CONFIRMED'
      ? labels.statusConfirmed
      : status === 'REJECTED'
        ? labels.statusRejected
        : labels.statusPending
  const tone =
    status === 'CONFIRMED'
      ? 'chip-success'
      : status === 'REJECTED'
        ? 'chip-warning'
        : 'chip-neutral'
  return <span className={`chip ${tone}`}>{text}</span>
}

/** The expiry line. Silent when there is no date — an absent date is not a fault. */
function RenewalLine({ validUntil, labels }: { validUntil: string | null; labels: FactLabels }) {
  const state = renewalState(validUntil ? new Date(validUntil) : null, new Date())
  if (state === 'none' || state === 'ok') return null
  return (
    <p
      className={`mt-1 text-xs ${state === 'expired' ? 'text-status-error-text' : 'text-status-warning-text'}`}
    >
      {state === 'expired' ? labels.renewalExpired : labels.renewalDue}
    </p>
  )
}

/** Field errors come from zod in German; other languages get one translated line. */
function FieldError({ messages }: { messages?: string[] }) {
  const t = useT()
  const locale = useLocale()
  const shown = residentFieldErrors(t, locale.id, messages)
  if (!shown?.length) return null
  return <p className="mt-1 text-xs text-status-error-text">{shown[0]}</p>
}

/** The action's (German) error, in the reader's language. */
function ActionError({ message }: { message?: string }) {
  const errorText = useResidentError()
  if (!message) return null
  return <p className="text-xs text-status-error-text">{errorText(message)}</p>
}

function dateValue(iso: string | null): string {
  return iso ? iso.slice(0, 10) : ''
}

/**
 * S4: "pick from the directory, or type your own". Picking fills the fields
 * below (re-mounted through `key`) and sends the entry's id; the server copies
 * the canonical name and number from the entry, so a fix there reaches
 * everyone. Typing your own stays the old path: staff review it.
 */
function DirectoryPicker({
  id,
  options,
  labels,
  value,
  onChange,
}: {
  id: string
  options: DirectoryOption[]
  labels: FactLabels
  value: string
  onChange: (value: string) => void
}) {
  if (options.length === 0) return null
  return (
    <div className="space-y-1">
      <label className="block text-xs text-ui-muted" htmlFor={id}>
        {labels.directoryPick}
      </label>
      <select
        id={id}
        name="directoryEntryId"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-h-[44px] tile px-3"
      >
        <option value="">{labels.directoryNone}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name} · {option.kindLabel}
          </option>
        ))}
      </select>
      <p className="text-xs text-ui-muted">{labels.directoryHint}</p>
    </div>
  )
}

export function ClientFactsBoard({
  locale,
  labels,
  insurances,
  contacts,
  legalContacts = [],
  permit,
  healthOptions = [],
  insurerOptions = [],
  legalOptions = [],
}: Props) {
  const [contactPick, setContactPick] = useState('')
  const [insurerPick, setInsurerPick] = useState('')
  const pickedContact = healthOptions.find((option) => option.id === contactPick)
  const pickedInsurer = insurerOptions.find((option) => option.id === insurerPick)
  const [insuranceState, insuranceAction, insurancePending] = useActionState(
    closing(saveInsurance, () => {
      setAddingInsurance(false)
      setEditingInsurance(null)
    }),
    EMPTY,
  )
  const [contactState, contactAction, contactPending] = useActionState(
    closing(saveHealthContact, () => setAddingContact(false)),
    EMPTY,
  )
  const [permitState, permitAction, permitPending] = useActionState(savePermit, EMPTY)

  const [editingInsurance, setEditingInsurance] = useState<string | null>(null)
  const [addingInsurance, setAddingInsurance] = useState(false)
  const [addingContact, setAddingContact] = useState(false)

  const isRtl = locale === 'ar'

  return (
    <div className="space-y-6" dir={isRtl ? 'rtl' : 'ltr'}>
      <header>
        <h1 className="page-title">{labels.title}</h1>
        <p className="mt-1 text-sm text-ui-muted">{labels.intro}</p>
        <p className="mt-2 text-xs text-ui-muted">{labels.privacy}</p>
      </header>

      {/* Krankenversicherung */}
      <section className="card">
        <h2 className="font-semibold text-ui-text">{labels.insurance}</h2>

        {insurances.length === 0 && !addingInsurance && (
          <p className="mt-2 text-sm text-ui-muted">{labels.insuranceEmpty}</p>
        )}

        <ul className="mt-3 space-y-3">
          {insurances.map((row) => (
            <li key={row.id} className="border-t border-ui-border pt-3">
              {editingInsurance === row.id ? (
                <form action={insuranceAction} className="space-y-2">
                  <input type="hidden" name="id" value={row.id} />
                  <label className="block text-xs text-ui-muted" htmlFor={`insurer-${row.id}`}>
                    {labels.insurerName}
                  </label>
                  <input
                    id={`insurer-${row.id}`}
                    name="insurerName"
                    defaultValue={row.insurerName}
                    className="w-full min-h-[44px] rounded-lg border border-ui-border px-3"
                    required
                  />
                  <FieldError messages={insuranceState.fieldErrors?.insurerName} />
                  <label className="block text-xs text-ui-muted" htmlFor={`policy-${row.id}`}>
                    {labels.policyNumber}
                  </label>
                  <input
                    id={`policy-${row.id}`}
                    name="policyNumber"
                    defaultValue={row.policyNumber ?? ''}
                    className="w-full min-h-[44px] rounded-lg border border-ui-border px-3"
                  />
                  <label className="block text-xs text-ui-muted" htmlFor={`until-${row.id}`}>
                    {labels.validUntil}
                  </label>
                  <DateInput
                    locale={locale}
                    id={`until-${row.id}`}
                    type="date"
                    name="validUntil"
                    defaultValue={dateValue(row.validUntil)}
                    className="w-full min-h-[44px] tile px-3"
                  />
                  <p className="text-xs text-ui-muted">{labels.validUntilHint}</p>
                  <ActionError message={insuranceState.error} />
                  <div className="flex gap-2">
                    <button className="btn-primary" disabled={insurancePending}>
                      {labels.save}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setEditingInsurance(null)}
                    >
                      {labels.cancel}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ui-text">{row.insurerName}</p>
                    {row.policyNumber && (
                      <p className="numeric text-xs text-ui-muted">{row.policyNumber}</p>
                    )}
                    <RenewalLine validUntil={row.validUntil} labels={labels} />
                    {row.staffNote && (
                      <p className="mt-1 text-xs text-ui-muted">
                        {labels.staffNote}: {row.staffNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <StatusChip status={row.status} labels={labels} />
                    <button
                      type="button"
                      className="btn-ghost min-h-[44px]"
                      onClick={() => setEditingInsurance(row.id)}
                    >
                      {labels.edit}
                    </button>
                    <RemoveFact kind="INSURANCE" id={row.id} labels={labels} />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        {addingInsurance ? (
          <form action={insuranceAction} className="mt-3 space-y-2 border-t border-ui-border pt-3">
            <DirectoryPicker
              id="new-insurer-directory"
              options={insurerOptions}
              labels={labels}
              value={insurerPick}
              onChange={setInsurerPick}
            />
            <label className="block text-xs text-ui-muted" htmlFor="new-insurer">
              {labels.insurerName}
            </label>
            <input
              key={`insurer-${insurerPick}`}
              id="new-insurer"
              name="insurerName"
              defaultValue={pickedInsurer?.name ?? ''}
              readOnly={Boolean(pickedInsurer)}
              className="w-full min-h-[44px] tile px-3"
              required
            />
            <FieldError messages={insuranceState.fieldErrors?.insurerName} />
            <label className="block text-xs text-ui-muted" htmlFor="new-policy">
              {labels.policyNumber}
            </label>
            <input
              id="new-policy"
              name="policyNumber"
              className="w-full min-h-[44px] rounded-lg border border-ui-border px-3"
            />
            <label className="block text-xs text-ui-muted" htmlFor="new-until">
              {labels.validUntil}
            </label>
            <DateInput
              locale={locale}
              id="new-until"
              type="date"
              name="validUntil"
              className="w-full min-h-[44px] tile px-3"
            />
            <p className="text-xs text-ui-muted">{labels.validUntilHint}</p>
            <ActionError message={insuranceState.error} />
            <div className="flex gap-2">
              <button className="btn-primary" disabled={insurancePending}>
                {labels.save}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setAddingInsurance(false)}>
                {labels.cancel}
              </button>
            </div>
          </form>
        ) : (
          <>
            <Saved show={insuranceState.ok === true} label={labels.saved} />
            <button
              type="button"
              className="btn-outline mt-3"
              onClick={() => setAddingInsurance(true)}
            >
              {labels.add}
            </button>
          </>
        )}
      </section>

      {/* Gesundheitsfachpersonen */}
      <section className="card">
        <h2 className="font-semibold text-ui-text">{labels.healthContacts}</h2>
        <p className="mt-1 text-xs text-ui-muted">{labels.healthContactsHint}</p>

        {contacts.length === 0 && !addingContact && (
          <p className="mt-2 text-sm text-ui-muted">{labels.healthContactsEmpty}</p>
        )}

        <ul className="mt-3 space-y-3">
          {contacts.map((row) => (
            <li
              key={row.id}
              className="flex items-start justify-between gap-3 border-t border-ui-border pt-3"
            >
              <div>
                <p className="font-medium text-ui-text">{row.name}</p>
                <p className="text-xs text-ui-muted">{row.profession}</p>
                {row.phone && <p className="numeric text-xs text-ui-muted">{row.phone}</p>}
                {row.address && <p className="text-xs text-ui-muted">{row.address}</p>}
                {row.note && <p className="mt-1 text-xs text-ui-muted">{row.note}</p>}
                {row.staffNote && (
                  <p className="mt-1 text-xs text-ui-muted">
                    {labels.staffNote}: {row.staffNote}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                <StatusChip status={row.status} labels={labels} />
                <RemoveFact kind="HEALTH_CONTACT" id={row.id} labels={labels} />
              </div>
            </li>
          ))}
        </ul>

        {addingContact ? (
          <form action={contactAction} className="mt-3 space-y-2 border-t border-ui-border pt-3">
            <DirectoryPicker
              id="contact-directory"
              options={healthOptions}
              labels={labels}
              value={contactPick}
              onChange={setContactPick}
            />
            <label className="block text-xs text-ui-muted" htmlFor="contact-name">
              {labels.contactName}
            </label>
            <input
              key={`name-${contactPick}`}
              id="contact-name"
              name="name"
              defaultValue={pickedContact?.name ?? ''}
              readOnly={Boolean(pickedContact)}
              className="w-full min-h-[44px] tile px-3"
              required
            />
            <FieldError messages={contactState.fieldErrors?.name} />
            <label className="block text-xs text-ui-muted" htmlFor="contact-profession">
              {labels.contactProfession}
            </label>
            <input
              key={`profession-${contactPick}`}
              id="contact-profession"
              name="profession"
              defaultValue={pickedContact?.kindLabel ?? ''}
              placeholder={labels.contactProfessionHint}
              className="w-full min-h-[44px] tile px-3"
              required
            />
            <FieldError messages={contactState.fieldErrors?.profession} />
            <label className="block text-xs text-ui-muted" htmlFor="contact-phone">
              {labels.contactPhone}
            </label>
            <input
              key={`phone-${contactPick}`}
              id="contact-phone"
              name="phone"
              defaultValue={pickedContact?.phone ?? ''}
              readOnly={Boolean(pickedContact)}
              inputMode="tel"
              className="w-full min-h-[44px] tile px-3"
            />
            <label className="block text-xs text-ui-muted" htmlFor="contact-address">
              {labels.contactAddress}
            </label>
            <input
              key={`address-${contactPick}`}
              id="contact-address"
              name="address"
              defaultValue={pickedContact?.address ?? ''}
              readOnly={Boolean(pickedContact)}
              className="w-full min-h-[44px] tile px-3"
            />
            <TextBox label={labels.contactNote} id="contact-note" name="note" rows={2} />
            <ActionError message={contactState.error} />
            <div className="flex gap-2">
              <button className="btn-primary" disabled={contactPending}>
                {labels.save}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setAddingContact(false)}>
                {labels.cancel}
              </button>
            </div>
          </form>
        ) : (
          <>
            <Saved show={contactState.ok === true} label={labels.saved} />
            <button
              type="button"
              className="btn-outline mt-3"
              onClick={() => setAddingContact(true)}
            >
              {labels.add}
            </button>
          </>
        )}
      </section>

      <LegalContactsSection rows={legalContacts} options={legalOptions} labels={labels} />

      {/* Aufenthaltsstatus */}
      <section data-guide="permit" className="card">
        <h2 className="font-semibold text-ui-text">{labels.permit}</h2>
        <p className="mt-1 text-xs text-ui-muted">{labels.permitHint}</p>

        <form action={permitAction} data-guide="permit-form" className="mt-3 space-y-2">
          <label className="block text-xs text-ui-muted" htmlFor="permit-type">
            {labels.permitType}
          </label>
          <select
            id="permit-type"
            name="type"
            defaultValue={permit?.type ?? 'UNSPECIFIED'}
            className="w-full min-h-[44px] rounded-lg border border-ui-border px-3"
          >
            {PERMIT_TYPES.map((type) => (
              <option key={type} value={type}>
                {labels.permitTypes[type]}
              </option>
            ))}
          </select>
          <label className="block text-xs text-ui-muted" htmlFor="permit-until">
            {labels.validUntil}
          </label>
          <DateInput
            locale={locale}
            id="permit-until"
            type="date"
            name="validUntil"
            defaultValue={dateValue(permit?.validUntil ?? null)}
            className="w-full min-h-[44px] tile px-3"
          />
          <p className="text-xs text-ui-muted">{labels.validUntilHint}</p>
          <RenewalLine validUntil={permit?.validUntil ?? null} labels={labels} />
          {permit?.staffNote && (
            <p className="text-xs text-ui-muted">
              {labels.staffNote}: {permit.staffNote}
            </p>
          )}
          <ActionError message={permitState.error} />
          <div className="flex items-center gap-3">
            <button className="btn-primary" disabled={permitPending}>
              {labels.save}
            </button>
            {permit && <StatusChip status={permit.status} labels={labels} />}
          </div>
        </form>
      </section>

      <p className="text-xs text-ui-muted">{labels.confirmMeaning}</p>
    </div>
  )
}

/**
 * F4: who represents or advises me legally. WHO, never WHAT about — there is
 * no field for the case, and the note says to keep it practical.
 */
function LegalContactsSection({
  rows,
  options,
  labels,
}: {
  rows: LegalContactRow[]
  options: DirectoryOption[]
  labels: FactLabels
}) {
  const [state, action, pending] = useActionState(
    closing(saveLegalContact, () => setAdding(false)),
    EMPTY,
  )
  const [adding, setAdding] = useState(false)
  const [pickId, setPickId] = useState('')
  const picked = options.find((option) => option.id === pickId)

  return (
    <section className="card">
      <h2 className="font-semibold text-ui-text">{labels.legalContacts}</h2>
      <p className="mt-1 text-xs text-ui-muted">{labels.legalContactsHint}</p>

      {rows.length === 0 && !adding && (
        <p className="mt-2 text-sm text-ui-muted">{labels.legalContactsEmpty}</p>
      )}

      <ul className="mt-3 space-y-3">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex items-start justify-between gap-3 border-t border-ui-border pt-3"
          >
            <div>
              <p className="font-medium text-ui-text">{row.name}</p>
              <p className="text-xs text-ui-muted">
                {row.role}
                {row.organisation ? ` · ${row.organisation}` : ''}
              </p>
              {row.phone && <p className="numeric text-xs text-ui-muted">{row.phone}</p>}
              {row.email && <p className="text-xs text-ui-muted">{row.email}</p>}
              {row.note && <p className="mt-1 text-xs text-ui-muted">{row.note}</p>}
              {row.staffNote && (
                <p className="mt-1 text-xs text-ui-muted">
                  {labels.staffNote}: {row.staffNote}
                </p>
              )}
            </div>
            <div className="flex flex-col items-end gap-2">
              <StatusChip status={row.status} labels={labels} />
              <RemoveFact kind="LEGAL_CONTACT" id={row.id} labels={labels} />
            </div>
          </li>
        ))}
      </ul>

      {adding ? (
        <form action={action} className="mt-3 space-y-2 border-t border-ui-border pt-3">
          <DirectoryPicker
            id="legal-directory"
            options={options}
            labels={labels}
            value={pickId}
            onChange={setPickId}
          />
          <label className="block text-xs text-ui-muted" htmlFor="legal-name">
            {labels.contactName}
          </label>
          <input
            key={`legal-name-${pickId}`}
            id="legal-name"
            name="name"
            defaultValue={picked?.name ?? ''}
            className="w-full min-h-[44px] tile px-3"
            required
          />
          <FieldError messages={state.fieldErrors?.name} />
          <label className="block text-xs text-ui-muted" htmlFor="legal-role">
            {labels.legalRole}
          </label>
          <input
            key={`legal-role-${pickId}`}
            id="legal-role"
            name="role"
            defaultValue={picked?.kindLabel ?? ''}
            placeholder={labels.legalRoleHint}
            className="w-full min-h-[44px] tile px-3"
            required
          />
          <FieldError messages={state.fieldErrors?.role} />
          <label className="block text-xs text-ui-muted" htmlFor="legal-organisation">
            {labels.legalOrganisation}
          </label>
          <input
            key={`legal-organisation-${pickId}`}
            id="legal-organisation"
            name="organisation"
            defaultValue={picked?.name ?? ''}
            readOnly={Boolean(picked)}
            className="w-full min-h-[44px] tile px-3"
          />
          <label className="block text-xs text-ui-muted" htmlFor="legal-phone">
            {labels.contactPhone}
          </label>
          <input
            key={`legal-phone-${pickId}`}
            id="legal-phone"
            name="phone"
            defaultValue={picked?.phone ?? ''}
            inputMode="tel"
            className="w-full min-h-[44px] tile px-3"
          />
          <label className="block text-xs text-ui-muted" htmlFor="legal-email">
            {labels.contactEmail}
          </label>
          <input
            id="legal-email"
            name="email"
            type="email"
            inputMode="email"
            className="w-full min-h-[44px] tile px-3"
          />
          <FieldError messages={state.fieldErrors?.email} />
          <TextBox label={labels.contactNote} id="legal-note" name="note" rows={2} />
          <p className="text-xs text-ui-muted">{labels.legalNoteHint}</p>
          <ActionError message={state.error} />
          <div className="flex gap-2">
            <button className="btn-primary" disabled={pending}>
              {labels.save}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setAdding(false)}>
              {labels.cancel}
            </button>
          </div>
        </form>
      ) : (
        <>
          <Saved show={state.ok === true} label={labels.saved} />
          <button type="button" className="btn-outline mt-3" onClick={() => setAdding(true)}>
            {labels.add}
          </button>
        </>
      )}
    </section>
  )
}
