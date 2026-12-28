'use client'

import { STAFF_INTL } from '@/lib/config/staff-language'
import { useState } from 'react'
import { CopyLink } from '@/components/ui/CopyLink'
import { QrCode } from '@/components/ui/QrCode'
import { CLAIM_INVITE_LABELS } from '@/lib/constants/labels'

type ClaimLinkButtonProps = { name: string } & (
  { userId: string; residentId?: never } | { residentId: string; userId?: never }
)

/**
 * Issues a personal, single-use claim link — a colleague's
 * (`userId`) or a client's (`residentId`) — and shows it once so staff can
 * pass it on. Issuing again revokes the old one.
 */
export function ClaimLinkButton({ userId, residentId, name }: ClaimLinkButtonProps) {
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function call(method: 'POST' | 'DELETE') {
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch('/api/auth/claim-invite', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(residentId ? { residentId } : { userId }),
      })
      const data = (await response.json()) as {
        success: boolean
        error?: string
        data?: { url: string; expiresAt: string }
      }
      if (!response.ok || !data.success) {
        setMessage(data.error ?? CLAIM_INVITE_LABELS.failed)
      } else if (method === 'POST' && data.data) {
        setLink(data.data)
      } else {
        setLink(null)
        setMessage(CLAIM_INVITE_LABELS.revoked)
      }
    } catch {
      setMessage(CLAIM_INVITE_LABELS.failed)
    }
    setBusy(false)
  }

  if (link) {
    return (
      <div className="flex max-w-xs flex-col items-end gap-1">
        <div className="flex items-center gap-2">
          <CopyLink shown url={link.url} label={`${CLAIM_INVITE_LABELS.action}: ${name}`} />
          <button
            type="button"
            onClick={() => call('DELETE')}
            disabled={busy}
            className="btn-ghost text-xs"
          >
            {CLAIM_INVITE_LABELS.revoke}
          </button>
        </div>
        {residentId && (
          <>
            <QrCode text={link.url} title={`${CLAIM_INVITE_LABELS.action}: ${name}`} />
            <p className="text-right text-xs text-ui-muted">{CLAIM_INVITE_LABELS.clientHint}</p>
          </>
        )}
        <p className="text-right text-xs text-ui-muted">
          {CLAIM_INVITE_LABELS.validUntil(new Date(link.expiresAt).toLocaleDateString(STAFF_INTL))}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => call('POST')}
        disabled={busy}
        className="btn-outline text-xs"
        aria-label={`${CLAIM_INVITE_LABELS.action}: ${name}`}
        title={CLAIM_INVITE_LABELS.actionHint}
      >
        {busy ? CLAIM_INVITE_LABELS.creating : CLAIM_INVITE_LABELS.action}
      </button>
      {message && (
        <p className="text-right text-xs text-ui-muted" role="status">
          {message}
        </p>
      )}
    </div>
  )
}
