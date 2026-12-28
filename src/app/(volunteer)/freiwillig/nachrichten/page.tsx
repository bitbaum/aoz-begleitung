import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/ui/Page'
import { getCurrentVolunteer } from '@/lib/auth'
import { memberUnreadByTandem, volunteerThreads, volunteerViewer } from '@/lib/tandem/messages'

export const metadata: Metadata = { title: 'Nachrichten' }
export const dynamic = 'force-dynamic'

/** The volunteer's conversations: one per running tandem. */
export default async function VolunteerMessagesPage() {
  const me = await getCurrentVolunteer()
  const viewer = me ? await volunteerViewer(me.id) : null
  const threads = viewer?.kind === 'VOLUNTEER' ? await volunteerThreads(viewer) : []
  // Most volunteers have one tandem: a list of one is a tap for nothing.
  if (threads.length === 1) redirect(`/freiwillig/tandem/${threads[0].id}`)
  const unread =
    viewer?.kind === 'VOLUNTEER' ? await memberUnreadByTandem(viewer) : new Map<string, number>()

  return (
    <div className="space-y-6">
      <PageHeader title="Nachrichten" />
      {threads.length === 0 ? (
        <EmptyState
          title="Noch keine Nachrichten"
          description="Sobald ein Tandem läuft, schreiben Sie sich hier."
        />
      ) : (
        <ul className="card divide-y divide-ui-border p-0">
          {threads.map((thread) => (
            <li key={thread.id}>
              <Link
                href={`/freiwillig/tandem/${thread.id}`}
                className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3 hover:bg-ui-subtle"
              >
                <span className="font-medium text-ui-text">{thread.clientName}</span>
                <span className="flex items-center gap-2">
                  {(unread.get(thread.id) ?? 0) > 0 ? (
                    <span className="chip-neutral numeric">{`${unread.get(thread.id)} neu`}</span>
                  ) : null}
                  <ChevronRight className="h-5 w-5 text-ui-muted" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
