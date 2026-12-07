'use client'

/**
 * Issue a partner link. The raw link exists only in this response — only its
 * hash is stored — so it is shown once, here, to copy and send.
 */

import { useActionState } from 'react'
import { issuePartnerLinkAction, type PartnerLinkIssueState } from '@/lib/actions/board'
import { BOARD_ADMIN_LABELS as B } from '@/lib/constants/labels/board'

export function PartnerLinkIssuer() {
  const [state, action, pending] = useActionState<PartnerLinkIssueState, FormData>(
    issuePartnerLinkAction,
    {},
  )
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-1 space-y-1.5">
          <span className="block text-sm font-medium text-ui-text">{B.partnerOrganisation}</span>
          <input name="organisation" required maxLength={200} className="input" />
        </label>
        <button type="submit" disabled={pending} className="btn-primary min-h-[44px]">
          {B.partnerIssue}
        </button>
      </form>
      {state.error ? (
        <p className="alert-error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.link ? (
        <div className="alert-success" role="status">
          <p className="text-sm">
            {B.partnerIssued} {state.organisation}:
          </p>
          <input
            readOnly
            value={state.link}
            onFocus={(event) => event.currentTarget.select()}
            className="input mt-2 font-mono text-xs"
            aria-label={B.partnerLinkLabel}
          />
          <p className="mt-1 text-xs">{B.partnerShownOnce}</p>
        </div>
      ) : null}
    </div>
  )
}
