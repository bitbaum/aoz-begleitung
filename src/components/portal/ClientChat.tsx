'use client'

import { PeopleChat, postMessage } from '@/components/messaging/PeopleChat'
import { useT } from '@/lib/i18n/LocaleProvider'
import type { Conversation } from '@/lib/messaging/conversation'

const URL = '/api/portal/messages'

/** The client's side of the conversation with their team. */
export function ClientChat({
  conversation,
  notice,
  initialDraft,
}: {
  conversation: Conversation
  notice?: React.ReactNode
  /**
   * Text the box opens with. The thread is one per client, so a person cannot
   * be chosen as recipient; «Wer hilft» addresses the message instead
   * («An <Name>: ») and the team reads who it is for.
   */
  initialDraft?: string
}) {
  const t = useT()
  return (
    <PeopleChat
      conversation={conversation}
      url={URL}
      send={(body, replyToId) => postMessage(URL, body, replyToId)}
      backHref="/portal"
      empty={t('messages.empty')}
      notice={notice}
      initialDraft={initialDraft}
    />
  )
}
