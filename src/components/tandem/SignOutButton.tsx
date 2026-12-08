'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/** Sign-out for the volunteer area — the same endpoint the staff menu uses. */
export function SignOutButton({ label }: { label: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="btn btn-ghost min-h-[44px]"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await fetch('/api/auth/logout', { method: 'POST' })
        router.replace('/login')
        router.refresh()
      }}
    >
      {label}
    </button>
  )
}
