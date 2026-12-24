'use client'

import { PersonThread, postMessage } from '@/components/messaging/PersonThread'
import { MESSAGES_LABELS } from '@/lib/constants/labels'
import type { MessageRow } from '@/lib/messaging/thread'

/** The team's side of a client's conversation. */
export function StaffReplyThread({
  residentId,
  threadId,
  initialMessages,
}: {
  residentId: string
  threadId: string
  initialMessages: MessageRow[]
}) {
  // The team answers as one: a colleague's reply sits on this side too.
  const fromStaff = (message: MessageRow) => message.authorUserId !== null
  return (
    <PersonThread
      threadId={threadId}
      initialMessages={initialMessages}
      self={{ kind: 'staff', userId: 'self' }}
      isMine={fromStaff}
      authorName={(message) =>
        fromStaff(message) ? MESSAGES_LABELS.fromStaff : MESSAGES_LABELS.fromResident
      }
      send={(text) => postMessage(`/api/messages/${residentId}`, text)}
      labels={{
        empty: MESSAGES_LABELS.empty,
        placeholder: MESSAGES_LABELS.replyPlaceholder,
        send: MESSAGES_LABELS.send,
        sendFailed: MESSAGES_LABELS.sendFailed,
      }}
    />
  )
}
