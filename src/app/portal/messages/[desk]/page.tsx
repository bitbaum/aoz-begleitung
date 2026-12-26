import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ClientChat } from '@/components/portal/ClientChat'
import { parseMessageDesk } from '@/lib/config/message-desks'
import { getRequestTranslator } from '@/lib/i18n/request'
import { clientDesk } from '@/lib/messaging/client-desks'
import { openAsClient } from '@/lib/messaging/queries'
import { requirePortalResident } from '@/lib/portal-auth'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.messages') }
}
export const dynamic = 'force-dynamic'

/** One conversation of the client: with the household team, or with one specialist. */
export default async function PortalConversationPage({
  params,
}: {
  params: Promise<{ desk: string }>
}) {
  const me = await requirePortalResident()
  const asked = parseMessageDesk((await params).desk.toUpperCase())
  const desk = asked && (await clientDesk(me.id, asked))
  if (!desk) notFound()

  const { t } = await getRequestTranslator()
  const name = desk.holder ?? t(desk.titleKey)
  const conversation = await openAsClient(me.id, desk.desk, { you: t('messages.you'), team: name })

  return (
    <>
      <h1 className="sr-only">
        {t('messages.title')}: {name}
      </h1>
      <ClientChat
        desk={desk.desk}
        conversation={conversation}
        notice={t(desk.noticeKey).replaceAll('{name}', name)}
      />
    </>
  )
}
