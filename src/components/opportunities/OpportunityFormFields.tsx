'use client'

import { DateInput } from '@/components/ui/DateInput'

/**
 * The opportunity form.
 *
 * Short on purpose: paste an advert or fill the essentials, publish. The rest
 * is folded and opens by itself when the assistant wrote something in it.
 *
 * Everything on it, the requirements above all, describes the PLACE. There is deliberately no field anywhere on this form that records
 * anything about a person’s status — see the note in src/lib/db/schema.ts.
 *
 * Every `name=` here is checked against the zod schema by
 * `opportunity-form-fields.test.ts`. A field the schema does not know is
 * stripped on save and vanishes with no error at all.
 *
 * ## Why this is a client component now
 *
 * Because the board was empty, and a listing is fourteen fields. A coach
 * holding a job ad — an e-mail, a PDF, a note from a phone call — had to
 * retype all of it, and the cost of entering a place is the thing standing
 * between residents and anything to apply for at all.
 *
 * The values live in one `useAiForm` store that both the coach and the
 * assistant write to, exactly as the resident intake form does. The inputs
 * keep their `name` attributes, so the enclosing `<form action={…}>` still
 * submits plain FormData and nothing about saving changed.
 *
 * TWO fields are withheld from the model, and both matter more than the
 * convenience does — see OPPORTUNITY_AI_EXCLUDED in lib/config/ai-forms.ts.
 * They are rendered here from the store like everything else, but the model is
 * never shown them and can never write them.
 */

import Link from '@/components/ui/Link'
import { useActionState } from 'react'
import { useAiForm } from '@fleet/ai-forms/react'
import { AiFormBar } from '@/components/forms/AiFormBar'
import type { OpportunityFormState } from '@/lib/actions/opportunities'
import {
  OPPORTUNITY_KIND_LABELS,
  PERMIT_REQUIREMENT_HINTS,
  PERMIT_REQUIREMENT_LABELS,
  permitRequirementIsStated,
  type OpportunityKindId,
  type OpportunityRecord,
  type PermitRequirementId,
} from '@/lib/config/opportunities'
import { CEFR_LEVELS } from '@/lib/config/learning'
import {
  readTaskMix,
  TASK_MIX_TASK_LABELS,
  TASK_MIX_TASKS,
  TASK_SHARE_LABELS,
  TASK_SHARE_UNKNOWN_LABEL,
  TASK_SHARES,
  taskMixFieldName,
} from '@/lib/config/task-mix'
import { OPPORTUNITY_FORM } from '@/lib/config/ai-forms'
import { PROGRAMME_LABELS, PROGRAMMES } from '@/lib/config/programmes'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'
import { OPPORTUNITIES_ADMIN_LABELS as L } from '@/lib/constants'
import { FoldSection } from '@/components/ui/FoldSection'
import { TextBox } from '@/components/ui/TextBox'

/** Which fields each fold holds, so it can open when one of them needs a look. */
const WHEN_FIELDS = ['schedule', 'seats', 'startsAt', 'endsAt']
const REQUIREMENT_FIELDS = ['germanLevel', 'programme', 'requirementNote']
const TASK_FIELDS = [...TASK_MIX_TASKS.map(taskMixFieldName), 'typicalDay']
const CONTACT_FIELDS = [
  'directoryEntryId',
  'contactName',
  'contactEmail',
  'contactPhone',
  'website',
]

type Props = {
  opportunity?: OpportunityRecord
  /** The save action. Returns a state rather than throwing. @see lib/actions/opportunities */
  action: (
    state: OpportunityFormState & { ok?: boolean },
    formData: FormData,
  ) => Promise<OpportunityFormState & { ok?: boolean }>
  /** Where «Abbrechen» goes back to. */
  cancelHref: string
  /**
   * `partner`: an organisation posting through its link (B5). The two
   * decisions that are staff's alone — the work-permit route and publishing —
   * are not offered at all, the organisation is the link's own, and the AI
   * assistant runs through the partner route instead of the staff one.
   */
  audience?: 'staff' | 'partner'
  /** The form-assist endpoint; the staff route by default. */
  aiEndpoint?: string
  /** Fixed organisation (partner links post for themselves only). */
  fixedOrganisation?: string
  /** What a new listing usually is on this desk. */
  defaultKind?: OpportunityKindId
  /**
   * Directory entries the coach may link the organisation to, sorted by name.
   * Staff only; a partner form never offers the directory.
   */
  directoryEntries?: readonly { id: string; name: string; town: string | null }[]
}

function dateInputValue(value?: Date | null) {
  return value ? value.toISOString().slice(0, 10) : ''
}

function numberInputValue(value?: number | null) {
  return value === null || value === undefined ? '' : String(value)
}

/**
 * The store's starting values.
 *
 * `null` everywhere for a new listing, and that is load-bearing rather than
 * tidy: the hook infers fill-vs-refine from whether ANY value has content, so
 * seeding a `kind` and `status: 'DRAFT'` — the defaults the
 * selects display — would make the very first instruction a refine, and a
 * refine cannot fill an empty form. The selects show those defaults by falling
 * back at render time instead, so what a coach sees is unchanged.
 */
function initialValues(opportunity?: OpportunityRecord): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  // The column holds one object; the form edits one select per task.
  const savedMix = readTaskMix(opportunity?.taskMix)
  for (const field of OPPORTUNITY_FORM.fields) {
    const task = TASK_MIX_TASKS.find((t) => taskMixFieldName(t) === field.name)
    if (task) {
      values[field.name] = savedMix?.[task] ?? null
      continue
    }
    if (!opportunity) {
      values[field.name] = null
      continue
    }
    const saved = (opportunity as unknown as Record<string, unknown>)[field.name]
    values[field.name] =
      saved instanceof Date ? dateInputValue(saved) : saved === undefined ? null : saved
  }
  return values
}

export function OpportunityFormFields({
  opportunity,
  action,
  cancelHref,
  audience = 'staff',
  aiEndpoint,
  fixedOrganisation,
  directoryEntries,
  defaultKind = 'VOLUNTEERING',
}: Props) {
  const isStaff = audience === 'staff'
  const form = useAiForm({
    target: OPPORTUNITY_FORM.key,
    fields: OPPORTUNITY_FORM.fields,
    initialValues: initialValues(opportunity),
    ...(aiEndpoint ? { endpoint: aiEndpoint } : {}),
  })

  // The `<form>` lives here rather than in the page so that a rejected save
  // returns into THIS component and leaves the store above untouched. Hoisted
  // to the page, a rejection unmounted the whole route and every value went
  // with it. @see OpportunityFormState
  const [state, submit, pending] = useActionState<
    OpportunityFormState & { ok?: boolean },
    FormData
  >(action, {})

  const text = (name: string) => (form.values[name] == null ? '' : String(form.values[name]))
  const set = (name: string) => (event: { target: { value: string } }) =>
    form.setValue(name, event.target.value)

  /** A field the assistant wrote is worth a glance before it is saved. */
  const touched = (name: string) => (form.isAiTouched(name) ? ' ring-1 ring-action/40' : '')

  /** A fold opens by itself when something in it needs a look. */
  const needsLook = (names: readonly string[]) =>
    names.some((name) => form.isAiTouched(name) || Boolean(state.fieldErrors?.[name]?.length))

  /** The directory already knows the organisation's name: never type it twice. */
  const pickDirectoryEntry = (id: string) => {
    form.setValue('directoryEntryId', id)
    const entry = directoryEntries?.find((candidate) => candidate.id === id)
    if (!entry) return
    if (!text('organisation').trim()) form.setValue('organisation', entry.name)
    if (!text('location').trim() && entry.town) form.setValue('location', entry.town)
  }

  const kind = (text('kind') || defaultKind) as OpportunityKindId
  const permitRequirement = (text('permitRequirement') || 'NONE') as PermitRequirementId
  const permitOpen = !permitRequirementIsStated(kind, permitRequirement)
  /** A saved listing keeps its state on save; the page has publish and archive. */
  const savedStatus = opportunity && opportunity.status !== 'DRAFT' ? opportunity.status : null

  return (
    <form action={submit} className="space-y-4">
      {opportunity ? <input type="hidden" name="id" value={opportunity.id} /> : null}

      <AiFormBar
        form={form}
        fillTitle={L.aiFillTitle}
        refineTitle={L.aiRefineTitle}
        fillHint={L.aiFillHint}
        refineHint={L.aiRefineHint}
        fillPlaceholder={L.aiFillPlaceholder}
        refinePlaceholder={L.aiRefinePlaceholder}
      />

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold text-ui-text">{L.sectionEssentials}</h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5 md:col-span-2">
            <span className="text-sm font-medium text-ui-text">{L.titleField}</span>
            <input
              name="title"
              value={text('title')}
              onChange={set('title')}
              placeholder={L.titlePlaceholder}
              required
              maxLength={160}
              className={`input${touched('title')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.organisation}</span>
            <input
              name="organisation"
              value={fixedOrganisation ?? text('organisation')}
              onChange={set('organisation')}
              readOnly={fixedOrganisation !== undefined}
              required
              maxLength={200}
              className={`input${touched('organisation')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.kindField}</span>
            <select
              name="kind"
              value={kind}
              onChange={set('kind')}
              className={`input${touched('kind')}`}
            >
              {Object.entries(OPPORTUNITY_KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.location}</span>
            <input
              name="location"
              value={text('location')}
              onChange={set('location')}
              maxLength={300}
              className={`input${touched('location')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.hoursPerWeek}</span>
            <input
              name="hoursPerWeek"
              type="number"
              min={1}
              value={numberInputValue(form.values.hoursPerWeek as number | null)}
              onChange={set('hoursPerWeek')}
              className={`input${touched('hoursPerWeek')}`}
            />
          </label>

          <TextBox
            className={`md:col-span-2${touched('description')}`}
            label={L.descriptionField}
            name="description"
            value={text('description')}
            onChange={set('description')}
            required
            maxLength={2000}
            rows={5}
          />

          {/* Staff only. A partner never states the route — the coach does,
              before publishing. @see permitRequirementIsStated */}
          {isStaff ? (
            <label className="space-y-1.5 md:col-span-2">
              <span className="text-sm font-medium text-ui-text">{L.permitRequirement}</span>
              {/* Never written by the assistant. @see OPPORTUNITY_AI_EXCLUDED */}
              <select
                name="permitRequirement"
                value={permitRequirement}
                onChange={set('permitRequirement')}
                className="input"
              >
                {Object.entries(PERMIT_REQUIREMENT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {permitOpen && value === 'NONE' ? L.permitRequirementChoose : label}
                  </option>
                ))}
              </select>
              {/* The server enforces the rule on both publish paths; it is said
                  here too so a coach meets it before pressing Veröffentlichen. */}
              <span className="block text-xs text-ui-muted">
                {permitOpen
                  ? L.permitRequirementWorkHint
                  : PERMIT_REQUIREMENT_HINTS[permitRequirement]}
              </span>
            </label>
          ) : (
            <p className="text-xs text-ui-muted md:col-span-2">{B.partnerPermitNote}</p>
          )}
        </div>
      </section>

      <FoldSection
        title={L.sectionWhen}
        hint={L.sectionWhenHint}
        defaultOpen={needsLook(WHEN_FIELDS)}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.schedule}</span>
            <input
              name="schedule"
              value={text('schedule')}
              onChange={set('schedule')}
              placeholder="z.B. Di + Do, 11–14 Uhr"
              maxLength={300}
              className={`input${touched('schedule')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.seats}</span>
            <input
              name="seats"
              type="number"
              min={1}
              value={numberInputValue(form.values.seats as number | null)}
              onChange={set('seats')}
              className={`input${touched('seats')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.startsAt}</span>
            <DateInput
              name="startsAt"
              type="date"
              value={text('startsAt')}
              onChange={set('startsAt')}
              className={`input${touched('startsAt')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.endsAt}</span>
            <DateInput
              name="endsAt"
              type="date"
              value={text('endsAt')}
              onChange={set('endsAt')}
              className={`input${touched('endsAt')}`}
            />
          </label>
        </div>
      </FoldSection>

      <FoldSection
        title={L.sectionRequirements}
        hint={L.sectionRequirementsHint}
        defaultOpen={needsLook(REQUIREMENT_FIELDS)}
      >
        <p className="text-sm text-ui-muted">{L.requirementsHint}</p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.germanLevel}</span>
            <select
              name="germanLevel"
              value={text('germanLevel')}
              onChange={set('germanLevel')}
              className={`input${touched('germanLevel')}`}
            >
              <option value="">{L.germanLevelAny}</option>
              {CEFR_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </label>

          {/* Optional. Clients ask for programmes by name («Gastrokurs»), so
              the board can be filtered by them. @see config/programmes.ts */}
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{B.programmeField}</span>
            <select
              name="programme"
              value={text('programme')}
              onChange={set('programme')}
              className={`input${touched('programme')}`}
            >
              <option value="">{B.programmeNone}</option>
              {PROGRAMMES.map((programme) => (
                <option key={programme} value={programme}>
                  {PROGRAMME_LABELS[programme]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 md:col-span-2">
            <span className="text-sm font-medium text-ui-text">{L.requirementNote}</span>
            <input
              name="requirementNote"
              value={text('requirementNote')}
              onChange={set('requirementNote')}
              maxLength={500}
              className={`input${touched('requirementNote')}`}
            />
          </label>
        </div>
      </FoldSection>

      {/* What a shift consists of. A listing is a contract of expectations:
          a client decides on this before a trial, and a task left on «Nicht
          bekannt» is shown to them as not known — never as "not part of it".
          @see lib/config/task-mix.ts */}
      <FoldSection
        title={B.taskMixTitle}
        hint={L.sectionTasksHint}
        defaultOpen={needsLook(TASK_FIELDS)}
      >
        <p className="text-sm text-ui-muted">{B.taskMixHint}</p>
        <div className="grid gap-4 md:grid-cols-2">
          {TASK_MIX_TASKS.map((task) => {
            const name = taskMixFieldName(task)
            return (
              <label key={task} className="space-y-1.5">
                <span className="text-sm font-medium text-ui-text">
                  {TASK_MIX_TASK_LABELS[task]}
                </span>
                <select
                  name={name}
                  value={text(name)}
                  onChange={set(name)}
                  className={`input${touched(name)}`}
                >
                  <option value="">{TASK_SHARE_UNKNOWN_LABEL}</option>
                  {TASK_SHARES.map((share) => (
                    <option key={share} value={share}>
                      {TASK_SHARE_LABELS[share]}
                    </option>
                  ))}
                </select>
              </label>
            )
          })}
        </div>
        {/* The texture a list of tasks cannot carry: «morgens Küche,
            nachmittags Gespräche». Machine-translated for the portal like the
            description. */}
        <TextBox
          className={touched('typicalDay')}
          label={B.typicalDayField}
          name="typicalDay"
          value={text('typicalDay')}
          onChange={set('typicalDay')}
          maxLength={1000}
          rows={3}
          placeholder={B.typicalDayPlaceholder}
        />
      </FoldSection>

      <FoldSection
        title={L.sectionContact}
        hint={L.sectionContactHint}
        defaultOpen={needsLook(CONTACT_FIELDS)}
      >
        <div className="grid gap-4 md:grid-cols-2">
          {/* Optional: the same organisation as a directory entry, so its
              address and phone are kept in one place. Never written by the
              assistant. @see OPPORTUNITY_AI_EXCLUDED */}
          {isStaff && directoryEntries && directoryEntries.length > 0 ? (
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-ui-text">{L.directoryEntryField}</span>
              <select
                name="directoryEntryId"
                value={text('directoryEntryId')}
                onChange={(event) => pickDirectoryEntry(event.target.value)}
                className="input"
              >
                <option value="">{L.directoryEntryNone}</option>
                {directoryEntries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.town ? `${entry.name} · ${entry.town}` : entry.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.contactName}</span>
            <input
              name="contactName"
              value={text('contactName')}
              onChange={set('contactName')}
              maxLength={200}
              className={`input${touched('contactName')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.contactEmail}</span>
            <input
              name="contactEmail"
              type="email"
              value={text('contactEmail')}
              onChange={set('contactEmail')}
              maxLength={200}
              className={`input${touched('contactEmail')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.contactPhone}</span>
            <input
              name="contactPhone"
              value={text('contactPhone')}
              onChange={set('contactPhone')}
              maxLength={80}
              className={`input${touched('contactPhone')}`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">{L.website}</span>
            <input
              name="website"
              type="url"
              value={text('website')}
              onChange={set('website')}
              maxLength={500}
              className={`input${touched('website')}`}
            />
          </label>
        </div>
      </FoldSection>

      {/* The reason the save did not go through, in the words the schema
          chose, next to the button that was pressed. */}
      {state.error ? (
        <p className="alert-error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p className="alert-success" role="status">
          {B.partnerSubmitted}
        </p>
      ) : null}

      {/* The state is the button that was pressed, not a select. Draft comes
          first in the markup on purpose: Enter in a text field presses the
          first button, and that must never publish. */}
      <div className="flex flex-wrap gap-3">
        {isStaff && !savedStatus ? (
          <>
            <button
              type="submit"
              name="status"
              value="DRAFT"
              className="btn-outline"
              disabled={pending}
            >
              {pending ? L.saving : L.saveDraft}
            </button>
            <button
              type="submit"
              name="status"
              value="PUBLISHED"
              className="btn-primary"
              disabled={pending}
            >
              {L.publish}
            </button>
          </>
        ) : (
          <button
            type="submit"
            {...(savedStatus ? { name: 'status', value: savedStatus } : {})}
            className="btn-primary"
            disabled={pending}
          >
            {pending ? L.saving : L.save}
          </button>
        )}
        <Link href={cancelHref} className="btn-ghost">
          {L.cancel}
        </Link>
      </div>
    </form>
  )
}
