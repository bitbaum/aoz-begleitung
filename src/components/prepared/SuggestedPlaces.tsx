'use client'

import Link from '@/components/ui/Link'
import { useActionState } from 'react'
import { addApplicant } from '@/lib/actions/opportunities'
import type { PlaceSuggestion } from '@/lib/prepared/places'

/** Places with the reasons they fit, each proposed with one press. */
export function SuggestedPlaces({
  residentId,
  places,
}: {
  residentId: string
  places: readonly PlaceSuggestion[]
}) {
  const [state, propose, pending] = useActionState(addApplicant, {})
  return (
    <>
      <ul className="divide-y divide-ui-border">
        {places.map((place) => (
          <li
            key={place.id}
            data-guide="place"
            className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1">
              <Link
                href={`/opportunities/${place.id}`}
                className="inline-flex min-h-[44px] items-center font-medium text-ui-text hover:text-action"
              >
                {place.title}
              </Link>
              <p className="text-sm text-ui-muted">{place.organisation}</p>
              <ul className="mt-1 text-sm text-ui-text">
                {place.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
                {place.gap && (
                  <li data-guide="place-gap" className="text-status-warning-text">
                    {place.gap}
                  </li>
                )}
              </ul>
            </div>
            <form action={propose}>
              <input type="hidden" name="residentId" value={residentId} />
              <input type="hidden" name="opportunityId" value={place.id} />
              <button type="submit" disabled={pending} className="btn-primary w-full sm:w-auto">
                Vorschlagen
              </button>
            </form>
          </li>
        ))}
      </ul>
      {state.error && (
        <p role="alert" className="alert-error text-sm">
          {state.error}
        </p>
      )}
    </>
  )
}
