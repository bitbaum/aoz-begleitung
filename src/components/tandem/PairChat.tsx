'use client'

import { PeopleChat } from '@/components/messaging/PeopleChat'
import { sendTandemMessage } from '@/lib/actions/tandem'
import { useT } from '@/lib/i18n/LocaleProvider'
import type { Conversation } from '@/lib/messaging/conversation'

const SIDES = {
  CLIENT: { api: '/api/portal/tandem', back: '/portal/tandem' },
  VOLUNTEER: { api: '/api/freiwillig/tandem', back: '/freiwillig' },
} as const

/** A tandem pair's conversation, for either of the two. */
export function PairChat({
  conversation,
  side,
}: {
  conversation: Conversation
  side: keyof typeof SIDES
}) {
  const t = useT()
  return (
    <PeopleChat
      conversation={conversation}
      url={`${SIDES[side].api}/${conversation.id}`}
      send={async (body, replyToId) => {
        const result = await sendTandemMessage(side, conversation.id, body, replyToId)
        if (!result.ok) throw new Error(result.error)
        return result.message
      }}
      backHref={SIDES[side].back}
      empty={t('tandem.threadEmpty')}
      // Both are told, every time, that the coordination can read this.
      notice={t('tandem.threadHint')}
    />
  )
}
