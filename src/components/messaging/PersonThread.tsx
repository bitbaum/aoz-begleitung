'use client'

import { useEffect, useRef, useState } from 'react'
import { Composer } from '@bitbaum/chatkit/react'
import { formatDateTime } from '@/lib/utils/formatting'
import {
  isSendableBody,
  mergeMessageRows,
  messageAuthor,
  type MessageParty,
  type MessageRow,
} from '@/lib/messaging/thread'

export interface PersonThreadLabels {
  empty: string
  placeholder: string
  send: string
  sendFailed: string
}

/**
 * A conversation between two people, the same for every pair in the product:
 * client and team, client and volunteer. The box is chatkit's `Composer`; this
 * adds the bubbles and the optimistic send.
 *
 * Optimistic: the message appears the moment it is sent. On a phone in a
 * building with poor reception, a box that empties and shows nothing for two
 * seconds reads as "it did not send", and people send again. If it fails the
 * bubble goes and the words stay in the box: a message you believe you sent is
 * worse than one you can see failed.
 *
 * No microphone: speech would go to a vendor nobody has approved for clients'
 * data. @see components/ui/TextBox.tsx
 */
export function PersonThread({
  threadId,
  initialMessages,
  initialBody = '',
  self,
  isMine,
  authorName,
  send,
  labels,
  intlTag,
  className = 'min-h-[60vh]',
}: {
  threadId: string
  initialMessages: MessageRow[]
  initialBody?: string
  /** The writer. Null for somebody who only reads: no box is drawn. */
  self: MessageParty | null
  /** Whether a bubble sits on the reader's side. */
  isMine: (message: MessageRow) => boolean
  authorName: (message: MessageRow) => string
  /** Deliver the text and return the stored row; throw when it did not arrive. */
  send?: (text: string) => Promise<MessageRow>
  labels: PersonThreadLabels
  intlTag?: string
  className?: string
}) {
  const [messages, setMessages] = useState(() => mergeMessageRows(threadId, [], initialMessages))
  const [body, setBody] = useState(initialBody)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const endRef = useRef<HTMLLIElement>(null)

  // Newest message in view on open: a conversation you have to scroll to read
  // the end of is one people stop reading.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length])

  // The draft is ours, so every path tells the box to leave it alone (`false`):
  // it empties when the bubble appears and comes back only if the send failed.
  async function deliver(raw: string): Promise<false> {
    if (!self || !send || sending) return false
    setFailed(false)
    if (!isSendableBody(raw)) {
      setFailed(true)
      return false
    }
    const text = raw.trim()
    const pendingId = `pending-${crypto.randomUUID()}`
    const pending: MessageRow = {
      id: pendingId,
      clientId: pendingId,
      ...messageAuthor(self),
      body: text,
      createdAt: new Date(),
      readAt: null,
    }
    setSending(true)
    setBody('')
    setMessages((current) => mergeMessageRows(threadId, current, [pending]))
    try {
      const stored = await send(text)
      setMessages((current) =>
        mergeMessageRows(threadId, current, [{ ...stored, clientId: pendingId }]),
      )
    } catch {
      setMessages((current) => current.filter((message) => message.id !== pendingId))
      setBody(raw)
      setFailed(true)
    } finally {
      setSending(false)
    }
    return false
  }

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      {messages.length === 0 ? (
        <p className="flex-1 py-6 text-center text-sm text-ui-muted">{labels.empty}</p>
      ) : (
        <ol className="flex-1 space-y-3 overflow-y-auto pe-1">
          {messages.map((message) => {
            const mine = isMine(message)
            return (
              <li key={message.id} className={mine ? 'flex justify-end' : 'flex justify-start'}>
                <div
                  className={`max-w-[85%] rounded-2xl border px-4 py-3 ${
                    mine
                      ? 'border-action/40 bg-action text-on-action'
                      : 'border-ui-border-strong bg-ui-surface text-ui-text'
                  }`}
                >
                  <p className={`eyebrow ${mine ? 'text-on-action/80' : ''}`}>
                    {authorName(message)}
                  </p>
                  <p className="written mt-1 whitespace-pre-line text-sm">{message.body}</p>
                  <p
                    className={`numeric mt-2 text-2xs ${mine ? 'text-on-action/75' : 'text-ui-muted'}`}
                  >
                    {formatDateTime(message.createdAt, intlTag)}
                  </p>
                </div>
              </li>
            )
          })}
          <li ref={endRef} />
        </ol>
      )}

      {self && send ? (
        <div className="sticky bottom-0 bg-ui-canvas pt-2">
          <Composer
            onSend={deliver}
            value={body}
            onValueChange={setBody}
            placeholder={labels.placeholder}
            ariaLabel={labels.placeholder}
            sending={sending}
            voice={false}
            layout="inline"
            labels={{ send: labels.send }}
            header={
              failed ? (
                <p role="alert" className="alert-error">
                  {labels.sendFailed}
                </p>
              ) : undefined
            }
          />
        </div>
      ) : null}
    </div>
  )
}

/** POST a message to one of the app's two JSON message routes. */
export async function postMessage(url: string, body: string): Promise<MessageRow> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  })
  const result = await response.json()
  if (!result.success) throw new Error(result.error)
  return result.data.message
}
