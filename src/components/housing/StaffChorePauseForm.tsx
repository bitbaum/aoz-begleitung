'use client'

import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { DateInput } from '@/components/ui/DateInput'
import { showToast } from '@/components/ui/Toast'
import { createTranslator } from '@/lib/i18n'
import { pauseReasonText } from '@/lib/i18n/chore-turn-labels'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'

const de = createTranslator(STAFF_LANGUAGE)
const REASONS = ['AWAY', 'ILLNESS', 'EXEMPT'] as const

/**
 * Staff recording "abwesend bis …" for a resident of the flat — typically the
 * one who is officially placed but not actually there. No turns, no share.
 */
export function StaffChorePauseForm({
  residents,
  today,
}: {
  residents: (NamedResident & { id: string })[]
  today: string
}) {
  const router = useRouter()
  const [residentId, setResidentId] = useState(residents[0]?.id ?? '')
  const [startsOn, setStartsOn] = useState(today)
  const [endsOn, setEndsOn] = useState('')
  const [reason, setReason] = useState<(typeof REASONS)[number]>('AWAY')
  const [busy, setBusy] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const res = await fetch('/api/chores/pauses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ residentId, startsOn, endsOn, reason }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast('error', body.error ?? de('error.generic'))
        return
      }
      showToast('success', de('chores.pauseSaved'))
      setEndsOn('')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  if (residents.length === 0) return null

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-4 items-end">
      <label className="block">
        <span className="label">{de('chores.participants')}</span>
        <select
          className="input"
          value={residentId}
          onChange={(e) => setResidentId(e.target.value)}
        >
          {residents.map((r) => (
            <option key={r.id} value={r.id}>
              {residentName(r)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">{de('chores.pauseFrom')}</span>
        <DateInput
          className="input"
          value={startsOn}
          min={today}
          required
          onChange={(e) => setStartsOn(e.target.value)}
        />
      </label>
      <label className="block">
        <span className="label">{de('chores.pauseUntil')}</span>
        <DateInput
          className="input"
          value={endsOn}
          min={startsOn || today}
          required
          onChange={(e) => setEndsOn(e.target.value)}
        />
      </label>
      <label className="block">
        <span className="label">{de('chores.pauseReason')}</span>
        <select
          className="input"
          value={reason}
          onChange={(e) => setReason(e.target.value as (typeof REASONS)[number])}
        >
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {pauseReasonText(de, r)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={busy || !endsOn} className="btn-primary sm:col-span-4">
        {de('chores.pauseSave')}
      </button>
    </form>
  )
}
