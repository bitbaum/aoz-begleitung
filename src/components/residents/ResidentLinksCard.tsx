'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import {
  addResidentLink,
  removeResidentLink,
  type ResidentLinkState,
} from '@/lib/actions/resident-links'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { RESIDENT_LINK_KINDS } from '@/lib/config/resident-links'
import { RESIDENT_LINK_LABELS as L } from '@/lib/constants/labels/housing-ops'

export interface ResidentLinkItem {
  linkId: string
  kind: string
  otherId: string
  otherName: string
  unitCode: string | null
}

/**
 * «Lebt / zieht zusammen mit» on a person's page: who, a link to them, and
 * (with `residents:write`) add and remove. The same link shows on both pages.
 */
export function ResidentLinksCard({
  residentId,
  links,
  options,
  canWrite,
}: {
  residentId: string
  links: ResidentLinkItem[]
  /** People of the same world who could be linked (not self, not linked yet). */
  options: { id: string; name: string }[]
  canWrite: boolean
}) {
  const [addState, addAction] = useActionState<ResidentLinkState, FormData>(addResidentLink, {})
  const [removeState, removeAction] = useActionState<ResidentLinkState, FormData>(
    removeResidentLink,
    {},
  )
  const error = addState.error ?? removeState.error

  return (
    <section className="card space-y-3" aria-labelledby="resident-links">
      <div>
        <h2 id="resident-links" className="text-lg font-semibold text-ui-text">
          {L.title}
        </h2>
      </div>

      {links.length === 0 ? (
        <p className="text-sm text-ui-muted">{L.empty}</p>
      ) : (
        <ul className="divide-y divide-ui-border">
          {links.map((link) => (
            <li
              key={link.linkId}
              className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 py-1"
            >
              <p className="text-sm text-ui-text">
                <Link href={`/residents/${link.otherId}`} className="font-medium hover:text-action">
                  {link.otherName}
                </Link>{' '}
                <span className="text-ui-muted">
                  · {L.kinds[link.kind] ?? link.kind} ·{' '}
                  {link.unitCode ? `${L.livesIn} ${link.unitCode}` : L.notHoused}
                </span>
              </p>
              {canWrite && (
                <form action={removeAction}>
                  <input type="hidden" name="linkId" value={link.linkId} />
                  <input type="hidden" name="residentId" value={residentId} />
                  <SubmitButton className="min-h-[44px] px-2 text-sm text-ui-muted hover:underline">
                    {L.remove}
                  </SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {canWrite && options.length > 0 && (
        <details>
          <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center text-sm font-medium text-action [&::-webkit-details-marker]:hidden">
            {L.add}
          </summary>
          <form action={addAction} className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            <input type="hidden" name="residentId" value={residentId} />
            <div>
              <label htmlFor="link-person" className="label">
                {L.person}
              </label>
              <select
                id="link-person"
                name="linkedResidentId"
                className="input"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  {L.pick}
                </option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="link-kind" className="label">
                {L.kind}
              </label>
              <select id="link-kind" name="kind" className="input" defaultValue="PARTNER">
                {RESIDENT_LINK_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {L.kinds[kind]}
                  </option>
                ))}
              </select>
            </div>
            <SubmitButton className="btn-outline min-h-[44px]">{L.add}</SubmitButton>
          </form>
        </details>
      )}

      {error && (
        <p role="alert" className="alert-error">
          {error}
        </p>
      )}
    </section>
  )
}
