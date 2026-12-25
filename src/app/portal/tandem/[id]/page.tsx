import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PairChat } from '@/components/tandem/PairChat'
import { getRequestTranslator } from '@/lib/i18n/request'
import { getPortalResident } from '@/lib/portal-auth'
import { clientViewer, openPairConversation } from '@/lib/tandem/messages'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('tandem.threadTitle') }
}

/** The client's side of the pair's conversation: only their own ACTIVE tandem. */
export default async function PortalTandemThreadPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const me = await getPortalResident()
  const viewer = me ? await clientViewer(me.id) : null
  const { id } = await params
  const opened = viewer ? await openPairConversation(id, viewer) : null
  if (!opened?.conversation.mayWrite) notFound()
  const { t } = await getRequestTranslator()

  return (
    <>
      <h1 className="sr-only">
        {t('tandem.threadTitle')}: {opened.subject.volunteerName}
      </h1>
      <PairChat conversation={opened.conversation} side="CLIENT" />
    </>
  )
}
