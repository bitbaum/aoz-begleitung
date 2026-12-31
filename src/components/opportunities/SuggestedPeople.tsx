'use client'

import Link from '@/components/ui/Link'
import { useActionState } from 'react'
import { addApplicant } from '@/lib/actions/opportunities'
import { residentInitials, residentName, type NamedResident } from '@/lib/utils/resident-name'

export interface PersonForPlace {
  person: NamedResident & { id: string }
  reasons: string[]
  gap: string | null
}

/** People who are looking for what a place offers, each asked with one press. */
export function SuggestedPeople({
  opportunityId,
  people,
}: {
  opportunityId: string
  people: readonly PersonForPlace[]
}) {
  const [state, propose, pending] = useActionState(addApplicant, {})
  return (
    <>
      <ul className="divide-y divide-ui-border">
        {people.map(({ person, reasons, gap }) => (
          <li
            key={person.id}
            className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
          >
            <span className="avatar-sm hidden shrink-0 sm:inline-flex" aria-hidden="true">
              {residentInitials(person)}
            </span>
            <div className="min-w-0 flex-1">
              <Link
                href={`/residents/${person.id}?tab=integration`}
                className="inline-flex min-h-[44px] items-center font-medium text-ui-text hover:text-action"
              >
                {residentName(person)}
              </Link>
              <ul className="text-sm text-ui-text">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
                {gap && <li className="text-status-warning-text">{gap}</li>}
              </ul>
            </div>
            <form action={propose}>
              <input type="hidden" name="residentId" value={person.id} />
              <input type="hidden" name="opportunityId" value={opportunityId} />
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
