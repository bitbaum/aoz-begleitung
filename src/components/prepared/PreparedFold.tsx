import type { Prepared } from '@/lib/prepared/types'
import { PreparedWork } from './PreparedWork'

/** Prepared work in a list of people: one is open, the others wait folded. */
export function PreparedFold({ prepared, open }: { prepared: Prepared; open: boolean }) {
  return (
    <details open={open} className="mt-3">
      <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-action">
        {prepared.kind === 'mail' ? 'E-Mail ist vorbereitet' : 'Nachricht ist vorbereitet'}
      </summary>
      <div className="rounded-lg bg-action-soft p-2">
        <PreparedWork prepared={prepared} />
      </div>
    </details>
  )
}
