'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

/**
 * Copies an address, or another text. Where the clipboard is blocked, or with `shown` (a link that
 * can be read only once), the address itself is there to be selected.
 */
export function CopyLink({
  url,
  label,
  shown = false,
  text = 'Link kopieren',
}: {
  url: string
  label: string
  shown?: boolean
  /** What the button says, for something that is not a link. */
  text?: string
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'blocked'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setState('copied')
    } catch {
      setState('blocked')
    }
  }

  const Icon = state === 'copied' ? Check : Copy
  return (
    <div className="flex min-w-0 items-center gap-2">
      {(shown || state === 'blocked') && (
        <input
          readOnly
          value={url}
          aria-label={label}
          onFocus={(event) => event.currentTarget.select()}
          className="input min-w-0 flex-1 text-sm"
        />
      )}
      {state !== 'blocked' && (
        <button
          type="button"
          onClick={copy}
          className="btn-outline shrink-0"
          aria-label={shown ? undefined : label}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          <span aria-live="polite">{state === 'copied' ? 'Kopiert' : text}</span>
        </button>
      )}
    </div>
  )
}
