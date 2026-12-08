'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { DateInput } from '@/components/ui/DateInput'
import { showToast } from '@/components/ui/Toast'
import { useLocale, useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import { dayText, fill, pauseReasonText } from '@/lib/i18n/chore-turn-labels'

interface OwnPause {
  id: string
  startsOn: string
  endsOn: string
  reason: string
}

const REASONS = ['AWAY', 'ILLNESS'] as const

/**
 * "Abwesend bis …" for oneself: no turns and no share for those days. Shown
 * with one's own running pauses and a "Bin zurück" to end one early.
 */
export function ChorePauseForm({ pauses, today }: { pauses: OwnPause[]; today: string }) {
  const t = useT()
  const locale = useLocale()
  const errorText = useResidentError()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [startsOn, setStartsOn] = useState(today)
  const [endsOn, setEndsOn] = useState('')
  const [reason, setReason] = useState<(typeof REASONS)[number]>('AWAY')
  const [busy, setBusy] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const res = await fetch('/api/portal/chores/pauses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startsOn, endsOn, reason }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast('error', errorText(body.error))
        return
      }
      showToast('success', t('chores.pauseSaved'))
      setOpen(false)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  async function end(id: string) {
    setBusy(true)
    try {
      const res = await fetch(`/api/portal/chores/pauses?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (!res.ok) showToast('error', t('error.generic'))
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card mb-6" aria-labelledby="pause-title">
      <h2 id="pause-title" className="font-semibold text-ui-text">
        {t('chores.pauseTitle')}
      </h2>
      <p className="text-sm text-ui-muted mt-1">{t('chores.pauseHint')}</p>

      {pauses.length > 0 && (
        <ul className="mt-3 space-y-2">
          {pauses.map((pause) => (
            <li key={pause.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-ui-text">
                {pauseReasonText(t, pause.reason)} ·{' '}
                {fill(t('chores.pausedUntil'), dayText(pause.endsOn, locale.intlTag))}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => end(pause.id)}
                className="btn-secondary min-h-[44px]"
              >
                {t('chores.pauseEnd')}
              </button>
            </li>
          ))}
        </ul>
      )}

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn-secondary min-h-[44px] mt-3"
        >
          {t('chores.pauseSave')}
        </button>
      ) : (
        <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="block text-sm font-medium text-ui-muted mb-1">
              {t('chores.pauseFrom')}
            </span>
            <DateInput
              locale={locale.intlTag}
              value={startsOn}
              min={today}
              required
              onChange={(e) => setStartsOn(e.target.value)}
              className="w-full rounded-lg border border-ui-border-strong p-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-ui-muted mb-1">
              {t('chores.pauseUntil')}
            </span>
            <DateInput
              locale={locale.intlTag}
              value={endsOn}
              min={startsOn || today}
              required
              onChange={(e) => setEndsOn(e.target.value)}
              className="w-full rounded-lg border border-ui-border-strong p-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-ui-muted mb-1">
              {t('chores.pauseReason')}
            </span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as (typeof REASONS)[number])}
              className="w-full rounded-lg border border-ui-border-strong p-3 text-sm min-h-[44px]"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {pauseReasonText(t, r)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={busy || !endsOn}
            className="btn-primary min-h-[44px] sm:col-span-3"
          >
            {t('chores.pauseSave')}
          </button>
        </form>
      )}
    </section>
  )
}
