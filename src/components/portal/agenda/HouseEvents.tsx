import type { Translator } from '@/lib/i18n'
import { EmptyState } from '@/components/ui/Page'
import { EventCreateForm } from '@/components/portal/EventCreateForm'
import { ConfirmEventAction } from '@/components/events/ConfirmEventAction'
import { formatZurichDateTime } from '@/lib/utils/local-time'
import {
  HOUSE_EVENT_CATEGORY_LABEL_KEYS,
  EVENT_RSVP_LABEL_KEYS,
  EVENT_RSVP_STATUSES,
} from '@/lib/config/events'
import {
  createEventAsResident,
  rsvpToEvent,
  cancelEvent,
  type HouseEventSummary,
} from '@/lib/actions/events'

async function submitCreateEvent(formData: FormData): Promise<void> {
  'use server'
  await createEventAsResident(formData)
}

async function submitRsvp(formData: FormData): Promise<void> {
  'use server'
  await rsvpToEvent(formData)
}

/**
 * One house event in the agenda: what, when, who is coming (by name — it is
 * my own house), RSVP, and cancel for the person who made it. Was part of
 * `/portal/events` until events and activities became one agenda.
 */
export function HouseEventCard({
  event,
  viewerId,
  isPast,
  t,
  intlTag,
}: {
  event: HouseEventSummary
  viewerId: string | null
  isPast: boolean
  t: Translator
  intlTag: string
}) {
  const myRsvp = viewerId ? event.rsvps.find((rsvp) => rsvp.residentId === viewerId) : undefined
  const isCreator = Boolean(viewerId && event.createdByResidentId === viewerId)
  const going = event.rsvps.filter((rsvp) => rsvp.status === 'GOING')

  return (
    <article key={event.id} className={`card ${isPast ? 'opacity-70' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-ui-text">{event.title}</span>
        <span className="chip chip-neutral">
          {t(HOUSE_EVENT_CATEGORY_LABEL_KEYS[event.category])}
        </span>
        {event.status === 'CANCELLED' ? (
          <span className="badge badge-ended">{t('events.cancelled')}</span>
        ) : null}
      </div>

      {event.status === 'CANCELLED' ? (
        <p className="alert-warning mt-2 text-sm" role="status">
          {t('events.cancelledNotice')}
        </p>
      ) : null}

      <p className="written mt-1 text-sm text-ui-muted">{event.description}</p>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ui-muted">
        <span className="numeric">{formatZurichDateTime(event.startsAt, intlTag)}</span>
        {event.location ? <span>{event.location}</span> : null}
        {event.createdByName ? (
          <span>
            {t('events.createdBy')}: {event.createdByName}
          </span>
        ) : null}
      </div>

      {/* Names, not a bare count. "3 × Ich komme" tells you how many people
          are coming; it does not tell you whether any of them is someone you
          would want to sit next to, which is the actual question. */}
      <p className="mt-2 text-sm text-ui-text">
        <span className="eyebrow">{t('events.attendees')}</span>{' '}
        {going.length > 0
          ? going.map((rsvp) => rsvp.residentName).join(', ')
          : t('events.noAttendees')}
      </p>

      {!isPast && event.status !== 'CANCELLED' ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {EVENT_RSVP_STATUSES.map((status) => (
            <form key={status} action={submitRsvp}>
              <input type="hidden" name="eventId" value={event.id} />
              <input type="hidden" name="status" value={status} />
              <button
                type="submit"
                aria-pressed={myRsvp?.status === status}
                className={
                  myRsvp?.status === status
                    ? 'btn-primary min-h-[44px] px-4'
                    : 'btn-outline min-h-[44px] px-4'
                }
              >
                {t(EVENT_RSVP_LABEL_KEYS[status])}
              </button>
            </form>
          ))}
          {isCreator ? (
            <ConfirmEventAction
              eventId={event.id}
              action={cancelEvent}
              copy={{
                trigger: t('events.cancel'),
                title: t('events.cancelConfirmTitle'),
                message: t('events.cancelConfirm'),
                confirm: t('events.cancel'),
                cancel: t('events.keep'),
                processing: t('learning.formSaving'),
                failed: t('opportunities.errorFailed'),
              }}
              buttonClassName="btn-ghost min-h-[44px] px-4"
            />
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

/**
 * Making a house event. With no placement there is no house to hold one in,
 * and the form would silently swallow the entry — same as the marketplace.
 */
export function HouseEventCreate({ placed, t }: { placed: boolean; t: Translator }) {
  return placed ? (
    <EventCreateForm action={submitCreateEvent} />
  ) : (
    <EmptyState title={t('placement.none')} />
  )
}
