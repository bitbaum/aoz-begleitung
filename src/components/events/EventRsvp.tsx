'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { showToast } from '@/components/ui/Toast'
import { rsvpToEvent } from '@/lib/actions/events'
import { EVENT_RSVP_LABEL_KEYS, EVENT_RSVP_STATUSES } from '@/lib/config/events'
import type { EventRsvpStatus } from '@/lib/db'
import { useResidentError, useT } from '@/lib/i18n/LocaleProvider'

/** «Ich komme» and its two alternatives. A refusal is said, not swallowed. */
export function EventRsvp({
  eventId,
  mine,
}: {
  eventId: string
  mine: EventRsvpStatus | undefined
}) {
  const t = useT()
  const errorText = useResidentError()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function answer(status: EventRsvpStatus) {
    startTransition(async () => {
      const data = new FormData()
      data.set('eventId', eventId)
      data.set('status', status)
      try {
        const result = await rsvpToEvent(data)
        if (!result.success) showToast('error', errorText(result.error))
        router.refresh()
      } catch {
        showToast('error', t('error.generic'))
      }
    })
  }

  return EVENT_RSVP_STATUSES.map((status) => (
    <button
      key={status}
      type="button"
      disabled={pending}
      aria-pressed={mine === status}
      onClick={() => answer(status)}
      className={`${mine === status ? 'btn-primary' : 'btn-outline'} min-h-[44px] px-4`}
    >
      {t(EVENT_RSVP_LABEL_KEYS[status])}
    </button>
  ))
}
