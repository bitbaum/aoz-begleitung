'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import {
  Messenger,
  quoteOf,
  type MessengerConversation,
  type MessengerEvent,
  type MessengerMessage,
  type MessengerTransport,
} from '@bitbaum/chatkit/messenger'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import type { Translator } from '@/lib/i18n'
import type { Conversation, ConversationMessage } from '@/lib/messaging/conversation'
import { MESSAGE_BODY_MAX_LENGTH } from '@/lib/messaging/thread'
import { APP_TIME_ZONE } from '@/lib/utils/local-time'

/** How often an open conversation looks for something new, while it is on screen. */
const LOOK_EVERY_MS = 8_000

type Send = (body: string, replyToId: string | null) => Promise<ConversationMessage>

const EPOCH = new Date(0)

function toConversation(c: Conversation): MessengerConversation {
  const newest = c.messages[c.messages.length - 1]
  return {
    id: c.id,
    subject: c.title,
    createdAt: EPOCH,
    participants: c.people.map((person) => ({
      actorId: person.id,
      kind: 'human',
      name: person.name,
      joinedAt: EPOCH,
      visibleFrom: 'thread-start',
      lastReadAt: person.readUpTo ? new Date(person.readUpTo) : undefined,
      canWrite: person.id !== c.viewerId || c.mayWrite,
    })),
    last: newest
      ? { body: newest.body, authorId: newest.authorId, createdAt: new Date(newest.createdAt) }
      : null,
  }
}

function toMessages(threadId: string, rows: readonly ConversationMessage[]): MessengerMessage[] {
  const plain = new Map(
    rows.map((row): [string, MessengerMessage] => [
      row.id,
      {
        id: row.id,
        threadId,
        authorId: row.authorId,
        body: row.body,
        createdAt: new Date(row.createdAt),
      },
    ]),
  )
  return rows.map((row) => {
    const answered = row.replyToId ? plain.get(row.replyToId) : undefined
    const message = plain.get(row.id)!
    return answered ? { ...message, replyTo: quoteOf(answered) } : message
  })
}

/** This app behind chatkit's Messenger: one conversation, text only. */
function transportFor(
  seed: Conversation,
  load: (() => Promise<Conversation>) | null,
  send: Send | null,
): MessengerTransport {
  let known = seed
  let fresh = true
  let sending = 0

  async function look(): Promise<Conversation> {
    if (load) known = await load()
    return known
  }

  return {
    conversations: async () => [toConversation(known)],
    messages: async () => {
      // The page came with its messages; only a later look asks again.
      const conversation = fresh ? known : await look()
      fresh = false
      return { messages: toMessages(conversation.id, conversation.messages), before: null }
    },
    send: async (id, draft) => {
      if (!send) throw new Error('This conversation is read only')
      sending += 1
      try {
        const stored = await send(draft.body, draft.replyTo?.id ?? null)
        known = { ...known, messages: [...known.messages, stored] }
        return {
          ...toMessages(id, [stored])[0],
          clientId: draft.clientId,
          replyTo: draft.replyTo ?? null,
        }
      } finally {
        sending -= 1
      }
    },
    subscribe: load
      ? (_scope, on: (event: MessengerEvent) => void) => {
          let stopped = false
          const timer = setInterval(async () => {
            if (document.visibilityState !== 'visible') return
            const before = new Set(known.messages.map((message) => message.id))
            const now = await look().catch(() => null)
            if (stopped || !now) return
            for (const message of toMessages(now.id, now.messages)) {
              if (before.has(message.id)) continue
              // The viewer's own, still on its way: `send` will bring it.
              if (sending > 0 && message.authorId === now.viewerId) continue
              on({ type: 'message', message })
            }
            for (const person of now.people) {
              if (person.id === now.viewerId || !person.readUpTo) continue
              const at = new Date(person.readUpTo)
              on({ type: 'read', conversationId: now.id, actorId: person.id, at })
            }
          }, LOOK_EVERY_MS)
          return () => {
            stopped = true
            clearInterval(timer)
          }
        }
      : undefined,
  }
}

function words(t: Translator, own: { empty: string; readOnly?: string }) {
  return {
    back: t('action.back'),
    thread: t('chat.thread'),
    threadEmpty: own.empty,
    threadFailed: t('chat.threadFailed'),
    retry: t('chat.retry'),
    loading: t('chat.loading'),
    people: t('chat.people'),
    newMessages: t('messages.unread'),
    jump: t('chat.jump'),
    you: t('messages.you'),
    sending: t('chat.sending'),
    sent: t('chat.sent'),
    read: t('chat.read'),
    notSent: t('chat.notSent'),
    retrySend: t('chat.retry'),
    discard: t('chat.discard'),
    placeholder: t('messages.placeholder'),
    composer: t('messages.placeholder'),
    send: t('messages.send'),
    sendFailed: t('messages.sendFailed'),
    cannotWrite: own.readOnly ?? t('chat.closed'),
    cancel: t('action.cancel'),
    close: t('action.close'),
    actions: t('chat.actions'),
    reply: t('chat.reply'),
    replyingTo: t('chat.replyingTo'),
    quoted: t('chat.quoted'),
    copy: t('chat.copy'),
    days: { today: t('chat.today'), yesterday: t('chat.yesterday') },
  }
}

interface PeopleChatProps {
  conversation: Conversation
  /** Where the conversation is read again; null for a page that stays as it was opened. */
  url: string | null
  /** Deliver the text and return the stored message; throw when it did not arrive. */
  send: Send | null
  backHref: string
  empty: string
  /** Where the box would be, for somebody who only reads. */
  readOnly?: string
  /** What everyone in the conversation should know. */
  notice?: React.ReactNode
  initialDraft?: string
}

/**
 * People writing to people: client and team, a tandem pair, the coordination
 * reading along. The screen is `Messenger` from chatkit; this says where the
 * messages come from and what the words are.
 *
 * No microphone: speech would go to a vendor nobody has approved for clients'
 * data. @see components/ui/TextBox.tsx
 */
export function PeopleChat(props: PeopleChatProps) {
  // Another conversation is another screen, never the old one with new words.
  return <ChatRoom key={props.conversation.id} {...props} />
}

function ChatRoom({
  conversation,
  url,
  send,
  backHref,
  empty,
  readOnly,
  notice,
  initialDraft,
}: PeopleChatProps) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()

  // One transport per conversation: a refreshed page must not start it over,
  // but it sends the way the newest render says.
  const sender = useRef(send)
  useEffect(() => {
    sender.current = send
  }, [send])
  const [transport] = useState(() =>
    transportFor(
      conversation,
      url ? () => fetchConversation(url) : null,
      send ? (body, replyToId) => (sender.current ?? send)(body, replyToId) : null,
    ),
  )

  return (
    <div className="chat-room">
      <Messenger
        viewer={{ id: conversation.viewerId }}
        transport={transport}
        conversationId={conversation.id}
        initial={{
          conversations: [toConversation(conversation)],
          thread: { messages: toMessages(conversation.id, conversation.messages), before: null },
        }}
        list={false}
        onBack={() => router.push(backHref)}
        notice={notice}
        fill="viewport"
        locale={locale.intlTag}
        timeZone={APP_TIME_ZONE}
        composer={{
          voice: false,
          attach: false,
          initialDraft: initialDraft ? () => initialDraft : undefined,
        }}
        labels={words(t, { empty, readOnly })}
      />
    </div>
  )
}

async function fetchConversation(url: string): Promise<Conversation> {
  const response = await fetch(url, { cache: 'no-store' })
  const result = await response.json()
  if (!result.success) throw new Error(result.error)
  return result.data.conversation
}

/** POST a message to one of the app's JSON message routes. */
export async function postMessage(
  url: string,
  body: string,
  replyToId: string | null,
): Promise<ConversationMessage> {
  if (body.length > MESSAGE_BODY_MAX_LENGTH) throw new Error('Too long')
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, replyToId }),
  })
  const result = await response.json()
  if (!result.success) throw new Error(result.error)
  return result.data.message
}
