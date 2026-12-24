'use client'

import { useState } from 'react'
import { CLAIM_INVITE_LABELS } from '@/lib/constants/labels'

/** A link to pass on: shown, selectable, and copied with one tap. */
export function CopyLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      // Clipboard can be blocked; the link stays selectable.
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        value={url}
        onFocus={(event) => event.currentTarget.select()}
        aria-label={label}
        className="input min-w-0 flex-1 text-xs"
      />
      <button type="button" onClick={copy} className="btn-primary min-h-[44px] text-xs">
        {copied ? CLAIM_INVITE_LABELS.copied : CLAIM_INVITE_LABELS.copy}
      </button>
    </div>
  )
}
