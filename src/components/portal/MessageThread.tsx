'use client'

import { PersonThread, postMessage } from '@/components/messaging/PersonThread'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import type { MessageRow } from '@/lib/messaging/thread'

/** The client's side of the conversation with their team. */
export function MessageThreadView({
  threadId,
  initialMessages,
  initialBody = '',
}: {
  threadId: string
  initialMessages: MessageRow[]
  /**
   * Text the box opens with. The thread is one per client, so a person cannot
   * be chosen as recipient; «Wer hilft» addresses the message instead
   * («An <Name>: ») and the team reads who it is for.
   */
  initialBody?: string
}) {
  const t = useT()
  const locale = useLocale()
  const mine = (message: MessageRow) => message.authorResidentId !== null
  return (
    <PersonThread
      threadId={threadId}
      initialMessages={initialMessages}
      initialBody={initialBody}
      self={{ kind: 'resident', residentId: 'self' }}
      isMine={mine}
      authorName={(message) => (mine(message) ? t('messages.you') : t('messages.staff'))}
      send={(text) => postMessage('/api/portal/messages', text)}
      labels={{
        empty: t('messages.empty'),
        placeholder: t('messages.placeholder'),
        send: t('messages.send'),
        sendFailed: t('messages.sendFailed'),
      }}
      intlTag={locale.intlTag}
    />
  )
}
