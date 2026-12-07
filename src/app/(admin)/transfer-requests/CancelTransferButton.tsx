'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { cancelTransferRequest } from '@/lib/actions/transfers'
import { COMPLETE_TRANSFER_LABELS as L } from '@/lib/constants/labels/housing-ops'

/** Withdraw a request nobody has carried out — it ends CANCELLED, not forgotten. */
export function CancelTransferButton({ requestId }: { requestId: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={pending}
        className="min-h-[44px] text-sm text-ui-muted hover:underline disabled:opacity-50"
        onClick={async () => {
          setPending(true)
          const result = await cancelTransferRequest({ requestId })
          setPending(false)
          if (result.success) router.refresh()
          else setError(result.error ?? null)
        }}
      >
        {L.cancel}
      </button>
      {error && (
        <span role="alert" className="text-sm text-status-error-text">
          {error}
        </span>
      )}
    </span>
  )
}
