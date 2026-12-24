'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

/** Copies an address. Where the clipboard is blocked, the address is shown to be selected. */
export function CopyLink({ url, label }: { url: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setState('copied')
    } catch {
      setState('blocked')
    }
  }

  if (state === 'blocked') {
    return (
      <input
        readOnly
        value={url}
        aria-label={label}
        onFocus={(event) => event.currentTarget.select()}
        className="input"
      />
    )
  }
  const Icon = state === 'copied' ? Check : Copy
  return (
    <button type="button" onClick={copy} className="btn-outline" aria-label={label}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span aria-live="polite">{state === 'copied' ? 'Kopiert' : 'Link kopieren'}</span>
    </button>
  )
}
