import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/ui/Page'
import { TandemThread } from '@/components/tandem/TandemThread'
import { getCurrentVolunteer } from '@/lib/auth'
import type { MessageParty } from '@/lib/messaging/thread'
import {
  loadTandemMessages,
  markTandemThreadRead,
  openThread,
  volunteerViewer,
} from '@/lib/tandem/messages'

export const metadata: Metadata = { title: 'Nachrichten im Tandem' }
export const dynamic = 'force-dynamic'

/**
 * The volunteer's side of the pair thread. Only their own ACTIVE tandem, in
 * their world (`openThread`); anything else is "not found". Opening it marks
 * the client's messages read.
 */
export default async function VolunteerTandemThreadPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const me = await getCurrentVolunteer()
  if (!me) notFound()
  const viewer = await volunteerViewer(me.id)
  const { id } = await params
  const opened = viewer ? await openThread(id, viewer) : null
  if (!opened || opened.access !== 'write') notFound()

  const self: MessageParty = { kind: 'staff', userId: me.id }
  await markTandemThreadRead(opened.subject.id, self)
  const messages = await loadTandemMessages(opened.subject.id)

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Nachrichten mit ${opened.subject.clientName}`}
        description="Hier schreiben nur Sie beide. Zum Schutz aller kann die Tandem-Koordination die Nachrichten lesen."
        backHref="/freiwillig"
        backLabel="Zurück"
      />
      <section className="card">
        <TandemThread
          tandemId={opened.subject.id}
          initialMessages={messages}
          self={self}
          side="VOLUNTEER"
          names={{ client: opened.subject.clientName, volunteer: opened.subject.volunteerName }}
          intlTag="de-CH"
          labels={{
            empty: 'Noch keine Nachrichten. Schreiben Sie ein erstes Hallo.',
            placeholder: 'Ihre Nachricht …',
            send: 'Senden',
            sending: 'Wird gesendet …',
            sendFailed: 'Nachricht konnte nicht gesendet werden. Bitte erneut versuchen.',
            you: 'Sie',
          }}
        />
      </section>
    </div>
  )
}
