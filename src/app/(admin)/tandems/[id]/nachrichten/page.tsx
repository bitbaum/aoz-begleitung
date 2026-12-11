import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { TandemThread } from '@/components/tandem/TandemThread'
import { requirePermission } from '@/lib/auth'
import { viewerWorld } from '@/lib/simulation/world'
import { loadTandemMessages, openThread } from '@/lib/tandem/messages'

export const metadata: Metadata = { title: 'Tandem-Nachrichten' }
export const dynamic = 'force-dynamic'

/**
 * The coordination reads a pair's thread for safeguarding — and only reads:
 * no composer, and its visit marks nothing read (the badge belongs to the
 * two members). A tandem of the other world is "not found".
 */
export default async function TandemThreadForCoordinatorPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const me = await requirePermission('tandem:coordinate')
  const { id } = await params
  const opened = await openThread(id, { kind: 'COORDINATOR', isSimulated: viewerWorld(me) })
  if (!opened) notFound()
  const messages = await loadTandemMessages(opened.subject.id)

  return (
    <PageShell>
      <PageHeader
        title={`${opened.subject.clientName} ↔ ${opened.subject.volunteerName}`}
        description="Nur lesen, zum Schutz beider. Die beiden wissen, dass die Koordination mitlesen kann; Ihr Lesen markiert nichts als gelesen."
        backHref="/tandems"
        backLabel="Tandems"
      />
      <section className="card">
        <TandemThread
          tandemId={opened.subject.id}
          initialMessages={messages}
          self={null}
          names={{ client: opened.subject.clientName, volunteer: opened.subject.volunteerName }}
          intlTag="de-CH"
          labels={{
            empty: 'Noch keine Nachrichten.',
            placeholder: '',
            send: '',
            sending: '',
            sendFailed: '',
            you: '',
          }}
        />
      </section>
    </PageShell>
  )
}
