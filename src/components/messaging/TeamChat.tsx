'use client'

import { useRouter } from 'next/navigation'
import { PeopleChat, postMessage } from '@/components/messaging/PeopleChat'
import { MESSAGES_LABELS } from '@/lib/constants/labels'
import type { MessageDesk } from '@/lib/config/message-desks'
import type { Conversation } from '@/lib/messaging/conversation'

/** The team's side of a client's conversation. */
export function TeamChat({
  residentId,
  desk,
  conversation,
  notice,
}: {
  residentId: string
  desk: MessageDesk
  conversation: Conversation
  notice: React.ReactNode
}) {
  const router = useRouter()
  const url = `/api/messages/${residentId}?desk=${desk}`
  return (
    <PeopleChat
      conversation={conversation}
      url={url}
      send={async (body, replyToId) => {
        const stored = await postMessage(url, body, replyToId)
        // Answered: the count in the menu and «Keine Antwort nötig» are over.
        router.refresh()
        return stored
      }}
      backHref="/messages"
      empty={MESSAGES_LABELS.threadEmpty}
      notice={notice}
    />
  )
}
