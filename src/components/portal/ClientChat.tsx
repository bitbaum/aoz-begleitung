'use client'

import { PeopleChat, postMessage } from '@/components/messaging/PeopleChat'
import { useT } from '@/lib/i18n/LocaleProvider'
import type { MessageDesk } from '@/lib/config/message-desks'
import type { Conversation } from '@/lib/messaging/conversation'

/** The client's side of a conversation with their team or one specialist. */
export function ClientChat({
  desk,
  conversation,
  notice,
}: {
  desk: MessageDesk
  conversation: Conversation
  notice: React.ReactNode
}) {
  const t = useT()
  const url = `/api/portal/messages?desk=${desk}`
  return (
    <PeopleChat
      conversation={conversation}
      url={url}
      send={(body, replyToId) => postMessage(url, body, replyToId)}
      backHref="/portal/messages"
      empty={t('messages.empty')}
      notice={notice}
    />
  )
}
