'use client'

import { PersonThread, type PersonThreadLabels } from '@/components/messaging/PersonThread'
import { sendTandemMessage } from '@/lib/actions/tandem'
import { isOwnMessage, type MessageParty, type MessageRow } from '@/lib/messaging/thread'

export interface TandemThreadLabels extends PersonThreadLabels {
  you: string
}

/**
 * The tandem pair's conversation (B15), for all three readers: the client and
 * the volunteer write (`side` set), the coordination only reads (no box, and
 * the action refuses it anyway).
 */
export function TandemThread({
  tandemId,
  initialMessages,
  self,
  side,
  names,
  labels,
  intlTag,
}: {
  tandemId: string
  initialMessages: MessageRow[]
  /** The reader as an author; null for the coordination. */
  self: MessageParty | null
  side?: 'CLIENT' | 'VOLUNTEER'
  /** How each member is shown: the client's chosen first name, the volunteer's. */
  names: { client: string; volunteer: string }
  labels: TandemThreadLabels
  intlTag: string
}) {
  const mine = (message: MessageRow) => self !== null && isOwnMessage(message, self)
  return (
    <PersonThread
      threadId={tandemId}
      initialMessages={initialMessages}
      self={side ? self : null}
      isMine={mine}
      authorName={(message) => {
        if (mine(message)) return labels.you
        return message.authorResidentId !== null ? names.client : names.volunteer
      }}
      send={
        side
          ? async (text) => {
              const result = await sendTandemMessage(side, tandemId, text)
              if (!result.ok) throw new Error(result.error)
              return result.message
            }
          : undefined
      }
      labels={labels}
      intlTag={intlTag}
      className=""
    />
  )
}
