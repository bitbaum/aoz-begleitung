'use client'

import { useTransition } from 'react'
import { Clock } from 'lucide-react'
import { putStepOff } from '@/lib/actions/next-steps'
import { LATER_DAYS } from '@/lib/next/later'

/** «Später»: put a step off without losing it. Works without a script too. */
export function LaterMenu({ stepId, onDone }: { stepId: string; onDone?: () => void }) {
  const [pending, startTransition] = useTransition()
  return (
    <details className="group relative">
      <summary className="btn-ghost cursor-pointer list-none px-3 [&::-webkit-details-marker]:hidden">
        <Clock className="h-4 w-4" aria-hidden="true" />
        Später
      </summary>
      <form
        action={(formData) =>
          startTransition(async () => {
            await putStepOff(formData)
            onDone?.()
          })
        }
        className="overlay-panel absolute end-0 z-30 mt-1 grid w-44 p-1"
      >
        <input type="hidden" name="stepId" value={stepId} />
        {LATER_DAYS.map(({ days, label }) => (
          <button
            key={days}
            type="submit"
            name="days"
            value={days}
            disabled={pending}
            className="min-h-[44px] rounded-md px-3 text-start hover:bg-ui-subtle"
          >
            {label}
          </button>
        ))}
      </form>
    </details>
  )
}
