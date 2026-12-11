'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { showToast } from '@/components/ui/Toast'
import { useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import { splitAtName } from '@/lib/i18n/chore-turn-labels'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'

interface IncomingSwap {
  id: string
  from: NamedResident & { id: string }
  message: string | null
}

/**
 * What the person on a round can do besides doing it: "Diesmal nicht" (ill,
 * away for a day — the round goes fairly to the next person), and answering a
 * flatmate's "Kannst du übernehmen?".
 */
export function ChoreRoundActions({
  taskId,
  myRoundId,
  incoming,
}: {
  taskId: string
  /** The open round, when it is the viewer's. */
  myRoundId: string | null
  incoming: IncomingSwap[]
}) {
  const t = useT()
  const errorText = useResidentError()
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function post(url: string, body: unknown, ok: string) {
    setBusy(true)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast('error', errorText(data.error))
        return
      }
      showToast('success', ok)
      router.refresh()
    } catch {
      showToast('error', t('error.generic'))
    } finally {
      setBusy(false)
    }
  }

  if (!myRoundId && incoming.length === 0) return null

  return (
    <div className="space-y-3">
      {incoming.map((swap) => {
        const [before, after] = splitAtName(t('chores.swapIncoming'))
        return (
          <div key={swap.id} className="p-3 rounded-lg bg-brand-primary/8">
            <p className="text-sm text-ui-text">
              {before}
              <span className="font-medium">{residentName(swap.from)}</span>
              {after}
            </p>
            {swap.message && <p className="text-sm text-ui-muted mt-1">{swap.message}</p>}
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                disabled={busy}
                className="btn-primary min-h-[44px]"
                onClick={() =>
                  post(
                    `/api/portal/chores/${taskId}/request/${swap.id}`,
                    { answer: 'accept' },
                    t('chores.swapAccepted'),
                  )
                }
              >
                {t('chores.swapAccept')}
              </button>
              <button
                type="button"
                disabled={busy}
                className="btn-secondary min-h-[44px]"
                onClick={() =>
                  post(
                    `/api/portal/chores/${taskId}/request/${swap.id}`,
                    { answer: 'decline' },
                    t('chores.swapDeclined'),
                  )
                }
              >
                {t('chores.swapDecline')}
              </button>
            </div>
          </div>
        )
      })}

      {myRoundId && (
        <div>
          <button
            type="button"
            disabled={busy}
            className="btn-secondary min-h-[44px]"
            onClick={() =>
              post(
                `/api/portal/chores/${taskId}/exempt`,
                { roundId: myRoundId },
                t('chores.exempted'),
              )
            }
          >
            {t('chores.exemptAction')}
          </button>
          <p className="text-xs text-ui-muted mt-1">{t('chores.exemptHint')}</p>
        </div>
      )}
    </div>
  )
}
