import { DateInput } from '@/components/ui/DateInput'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EmptyState, PageHeader, PageShell } from '@/components/ui/Page'
import { EVENTS_ADMIN_LABELS } from '@/lib/constants'
import {
  listStaffEvents,
  createEventAsStaff,
  cancelEvent,
  deleteEvent,
  listEventUnitOptions,
} from '@/lib/actions/events'
import { eventUnitOptions, mayDeleteEvent } from '@/lib/config/events'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { ConfirmEventAction } from '@/components/events/ConfirmEventAction'
import { UI_LABELS } from '@/lib/constants'
import { formatZurichDateTime } from '@/lib/utils/local-time'
import { hasPermission, requirePermission } from '@/lib/auth'
import { ChoiceField } from '@/components/forms/ChoiceField'
import { loadChoices } from '@/lib/choices/load'
import { FoldSection } from '@/components/ui/FoldSection'
import { TextBox } from '@/components/ui/TextBox'

export const metadata: Metadata = { title: EVENTS_ADMIN_LABELS.pageTitle }
export const dynamic = 'force-dynamic'

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'badge-pending',
  PUBLISHED: 'badge-active',
  CANCELLED: 'badge-ended',
}

/** A refusal is said under the form, which keeps what was typed. */
async function submitCreateEvent(formData: FormData) {
  'use server'
  const result = await createEventAsStaff(formData)
  if (!result.success) return { ...result, error: EVENTS_ADMIN_LABELS.createFailed }
  redirect('/events?ok=created')
}

/** Who answered, by name: the person preparing the evening needs to know. */
function answered(
  event: Awaited<ReturnType<typeof listStaffEvents>>[number],
  status: 'GOING' | 'MAYBE',
): string[] {
  return event.rsvps.filter((rsvp) => rsvp.status === status).map((rsvp) => rsvp.residentName)
}

export default async function EventsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>
}) {
  const { ok } = await searchParams
  const staff = await requirePermission('events:read')
  const canWriteEvents = hasPermission(staff, 'events:write')
  const [events, homes] = await Promise.all([listStaffEvents(), loadChoices(staff, 'homes:all')])
  // A list short enough to read says who lives where; a long one is searched.
  const units = homes.searched ? null : eventUnitOptions(await listEventUnitOptions())

  // What is coming, soonest first; what is over is a tap away, latest first.
  const now = new Date()
  const byStart = [...events].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  const upcoming = byStart.filter((event) => event.startsAt >= now)
  const past = byStart.filter((event) => event.startsAt < now).reverse()

  const rows = (list: typeof events) => (
    <div className="sheet">
      {list.map((event) => {
        const coming = answered(event, 'GOING')
        const maybe = answered(event, 'MAYBE')
        const going = coming.length
        return (
          <div
            key={event.id}
            className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5"
          >
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-medium text-ui-text">{event.title}</p>
              <p className="text-sm text-ui-text">
                {[formatZurichDateTime(event.startsAt), event.location, event.housingUnitCode]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p className="line-clamp-2 text-sm text-ui-muted">{event.description}</p>
              {coming.length > 0 ? (
                <p className="mt-1 text-sm text-ui-text">
                  {EVENTS_ADMIN_LABELS.rsvps} ({coming.length}): {coming.join(', ')}
                </p>
              ) : null}
              {maybe.length > 0 ? (
                <p className="mt-1 text-sm text-ui-muted">
                  {EVENTS_ADMIN_LABELS.maybes} ({maybe.length}): {maybe.join(', ')}
                </p>
              ) : null}
              {event.status !== 'PUBLISHED' ? (
                <p className="mt-1.5">
                  <span className={`badge ${STATUS_BADGE[event.status]}`}>
                    {EVENTS_ADMIN_LABELS.status[event.status]}
                  </span>
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-wrap">
              {canWriteEvents && event.status !== 'CANCELLED' ? (
                <ConfirmEventAction
                  eventId={event.id}
                  action={cancelEvent}
                  buttonClassName="btn-ghost"
                  copy={{
                    trigger: EVENTS_ADMIN_LABELS.cancel,
                    title: EVENTS_ADMIN_LABELS.cancelConfirmTitle,
                    message: EVENTS_ADMIN_LABELS.cancelConfirm(going),
                    confirm: EVENTS_ADMIN_LABELS.cancel,
                    cancel: EVENTS_ADMIN_LABELS.keep,
                    processing: UI_LABELS.processing,
                    failed: EVENTS_ADMIN_LABELS.failed,
                  }}
                />
              ) : null}
              {canWriteEvents && mayDeleteEvent(event) ? (
                <ConfirmEventAction
                  eventId={event.id}
                  action={deleteEvent}
                  copy={{
                    trigger: EVENTS_ADMIN_LABELS.delete,
                    title: EVENTS_ADMIN_LABELS.deleteConfirmTitle,
                    message: EVENTS_ADMIN_LABELS.deleteConfirm,
                    confirm: EVENTS_ADMIN_LABELS.delete,
                    cancel: UI_LABELS.cancel,
                    processing: UI_LABELS.processing,
                    failed: EVENTS_ADMIN_LABELS.failed,
                  }}
                  buttonClassName="btn-ghost text-status-error-text"
                />
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )

  return (
    <PageShell>
      <PageHeader
        title={EVENTS_ADMIN_LABELS.pageTitle}
        description={EVENTS_ADMIN_LABELS.pageDescription}
      />

      {ok ? (
        <p className="alert-success" role="status">
          {EVENTS_ADMIN_LABELS.created}
        </p>
      ) : null}

      {canWriteEvents ? (
        <FoldSection title={EVENTS_ADMIN_LABELS.createTitle} defaultOpen={events.length === 0}>
          <AnswerForm
            action={submitCreateEvent}
            resetOnDone
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div className="sm:col-span-2">
              <label htmlFor="ev-title" className="label">
                {EVENTS_ADMIN_LABELS.formTitle}
              </label>
              <input id="ev-title" name="title" required className="input" />
            </div>
            <div className="sm:col-span-2">
              <TextBox
                label={EVENTS_ADMIN_LABELS.formDescription}
                id="ev-description"
                name="description"
                required
                rows={2}
              />
            </div>
            <div>
              <label htmlFor="ev-unit" className="label">
                {EVENTS_ADMIN_LABELS.formUnit}
              </label>
              {/* Blank first: a pre-selected first code is a choice nobody made. */}
              {units ? (
                <select
                  id="ev-unit"
                  name="housingUnitId"
                  required
                  defaultValue=""
                  className="input"
                >
                  <option value="" disabled>
                    {EVENTS_ADMIN_LABELS.unitChoose}
                  </option>
                  {units.occupied.length > 0 ? (
                    <optgroup label={EVENTS_ADMIN_LABELS.unitGroupOccupied}>
                      {units.occupied.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.label}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {units.empty.length > 0 ? (
                    <optgroup label={EVENTS_ADMIN_LABELS.unitGroupEmpty}>
                      {units.empty.map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.label}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              ) : (
                <ChoiceField
                  id="ev-unit"
                  name="housingUnitId"
                  required
                  choices={homes}
                  placeholder={EVENTS_ADMIN_LABELS.unitChoose}
                />
              )}
            </div>
            <div>
              <label htmlFor="ev-category" className="label">
                {EVENTS_ADMIN_LABELS.formCategory}
              </label>
              <select
                id="ev-category"
                name="category"
                className="input"
                defaultValue="HOUSE_MEETING"
              >
                {Object.entries(EVENTS_ADMIN_LABELS.category).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ev-location" className="label">
                {EVENTS_ADMIN_LABELS.formLocation}
              </label>
              <input id="ev-location" name="location" className="input" />
            </div>
            <div>
              <label htmlFor="ev-startsAt" className="label">
                {EVENTS_ADMIN_LABELS.formStartsAt}
              </label>
              <DateInput
                id="ev-startsAt"
                name="startsAt"
                type="datetime-local"
                required
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-primary min-h-[44px] px-6">
                {EVENTS_ADMIN_LABELS.submit}
              </button>
            </div>
          </AnswerForm>
        </FoldSection>
      ) : null}

      {events.length === 0 ? (
        <EmptyState title={EVENTS_ADMIN_LABELS.emptyTitle} />
      ) : (
        <>
          {upcoming.length > 0 ? (
            <div data-guide="events">{rows(upcoming)}</div>
          ) : (
            <EmptyState title={EVENTS_ADMIN_LABELS.noneUpcoming} />
          )}
          {past.length > 0 ? (
            <FoldSection title={EVENTS_ADMIN_LABELS.pastTitle(past.length)}>
              <div className="-mx-4 -mb-5 sm:-mx-5">{rows(past)}</div>
            </FoldSection>
          ) : null}
        </>
      )}
    </PageShell>
  )
}
