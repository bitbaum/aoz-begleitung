'use client'

import { ExternalLink } from 'lucide-react'
import { useActionState } from 'react'
import { skipLead, takeLead } from '@/lib/actions/leads'
import {
  isWorkKind,
  OPPORTUNITY_KIND_LABELS,
  PERMIT_REQUIREMENT_LABELS,
  type PermitRequirementId,
} from '@/lib/config/opportunities'
import { TASK_MIX_TASK_LABELS, type TaskMixTaskId } from '@/lib/config/task-mix'
import type { LeadRow } from '@/lib/leads/queue'

const WORK_ROUTES: readonly PermitRequirementId[] = ['EMPLOYER_NOTIFIES', 'PERMIT_REQUIRED']

/** Jobs to say yes or no to. Yes puts it on the board and tells whom it suits. */
export function LeadList({
  leads,
  usualRoute,
}: {
  leads: readonly LeadRow[]
  usualRoute: PermitRequirementId | null
}) {
  return (
    <ul className="divide-y divide-ui-border">
      {leads.map((lead) => (
        <Lead key={lead.id} lead={lead} usualRoute={usualRoute} />
      ))}
    </ul>
  )
}

function Lead({ lead, usualRoute }: { lead: LeadRow; usualRoute: PermitRequirementId | null }) {
  const [state, take, pending] = useActionState(takeLead, {})
  const tasks = Object.keys(lead.taskMix) as TaskMixTaskId[]
  const route = `route-${lead.id}`
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 xl:flex-row xl:items-end">
      <div data-guide="lead" className="min-w-0 flex-1">
        <p className="font-medium text-ui-text">{lead.title}</p>
        <p className="text-sm text-ui-muted">
          {[OPPORTUNITY_KIND_LABELS[lead.kind], lead.organisation, lead.location]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {lead.suits > 0 ? (
          <p className="mt-1 text-sm text-status-success-text">
            {lead.suits === 1 ? 'Eine Person sucht' : `${lead.suits} Personen suchen`} so etwas
            {tasks.length > 0
              ? `: ${tasks.map((task) => TASK_MIX_TASK_LABELS[task]).join('; ')}`
              : ''}
          </p>
        ) : null}
        {lead.url ? (
          <a
            href={lead.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-action hover:underline"
          >
            Inserat ansehen
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : null}
        {state.error ? (
          <p role="alert" className="alert-error mt-2 text-sm">
            {state.error}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <form action={take} className="flex flex-1 flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={lead.id} />
          {isWorkKind(lead.kind) ? (
            <div className="w-full sm:w-auto">
              <label htmlFor={route} className="label">
                Bewilligung
              </label>
              <select
                id={route}
                name="permit"
                required
                defaultValue={usualRoute ?? ''}
                className="input"
              >
                {usualRoute ? null : <option value="">Bitte wählen</option>}
                {WORK_ROUTES.map((value) => (
                  <option key={value} value={value}>
                    {PERMIT_REQUIREMENT_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <input type="hidden" name="permit" value="NONE" />
          )}
          <button type="submit" data-guide="lead-yes" disabled={pending} className="btn-primary">
            {pending ? 'Moment …' : 'Ja, aufnehmen'}
          </button>
        </form>
        <form action={skipLead.bind(null, lead.id)}>
          <button type="submit" data-guide="lead-no" className="btn-ghost">
            Passt nicht
          </button>
        </form>
      </div>
    </li>
  )
}
