import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PairChat } from '@/components/tandem/PairChat'
import { getCurrentVolunteer } from '@/lib/auth'
import { openPairConversation, volunteerViewer } from '@/lib/tandem/messages'

export const metadata: Metadata = { title: 'Nachrichten im Tandem' }
export const dynamic = 'force-dynamic'

/**
 * The volunteer's side of the pair's conversation. Only their own ACTIVE
 * tandem, in their world (`openThread`); anything else is "not found".
 */
export default async function VolunteerTandemThreadPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const me = await getCurrentVolunteer()
  const viewer = me ? await volunteerViewer(me.id) : null
  const { id } = await params
  const opened = viewer ? await openPairConversation(id, viewer) : null
  if (!opened?.conversation.mayWrite) notFound()

  return (
    <>
      <h1 className="sr-only">Nachrichten mit {opened.subject.clientName}</h1>
      <div data-guide="chat">
        <PairChat conversation={opened.conversation} side="VOLUNTEER" />
      </div>
    </>
  )
}
