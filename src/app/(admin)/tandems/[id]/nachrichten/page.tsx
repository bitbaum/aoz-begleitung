import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PeopleChat } from '@/components/messaging/PeopleChat'
import { requirePermission } from '@/lib/auth'
import { viewerWorld } from '@/lib/simulation/world'
import { openPairConversation } from '@/lib/tandem/messages'

export const metadata: Metadata = { title: 'Tandem-Nachrichten' }
export const dynamic = 'force-dynamic'

/**
 * The coordination reads a pair's thread for safeguarding — and only reads:
 * no box, and its visit marks nothing read (the badge belongs to the two
 * members). A tandem of the other world is "not found".
 */
export default async function TandemThreadForCoordinatorPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const me = await requirePermission('tandem:coordinate')
  const { id } = await params
  const opened = await openPairConversation(id, {
    kind: 'COORDINATOR',
    isSimulated: viewerWorld(me),
  })
  if (!opened) notFound()

  return (
    <>
      <h1 className="sr-only">
        Nachrichten von {opened.subject.clientName} und {opened.subject.volunteerName}
      </h1>
      <PeopleChat
        conversation={opened.conversation}
        url={null}
        send={null}
        backHref="/tandems"
        empty="Noch keine Nachrichten."
        readOnly="Sie lesen mit, zum Schutz beider. Die beiden wissen das."
      />
    </>
  )
}
