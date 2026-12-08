'use client'

import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { sendTandemMessage } from '@/lib/actions/tandem'
import {
  MESSAGE_BODY_MAX_LENGTH,
  isOwnMessage,
  isSendableBody,
  mergeMessageRows,
  type MessageParty,
  type MessageRow,
} from '@/lib/messaging/thread'
import { formatDateTime } from '@/lib/utils/formatting'
import { TextBox } from '@/components/ui/TextBox'

export interface TandemThreadLabels {
  empty: string
  placeholder: string
  send: string
  sending: string
  sendFailed: string
  you: string
}

/**
 * The tandem pair's conversation (B15). One component for all three readers:
 * the client and the volunteer write (`side` set), the coordination only reads
 * (`side` absent — no composer is rendered, and the action refuses it anyway).
 *
 * Optimistic like the resident ↔ team thread: the message shows at once and
 * is taken back, with its text returned to the box, if the send fails.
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
  const [messages, setMessages] = useState(() => mergeMessageRows(tandemId, [], initialMessages))
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const endRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length])

  async function send(event: React.FormEvent) {
    event.preventDefault()
    if (!side || !self || !isSendableBody(body) || sending) return
    const text = body.trim()
    setSending(true)
    setFailed(false)
    setBody('')

    const pendingId = `pending-${crypto.randomUUID()}`
    const pending: MessageRow = {
      id: pendingId,
      clientId: pendingId,
      authorResidentId: self.kind === 'resident' ? self.residentId : null,
      authorUserId: self.kind === 'staff' ? self.userId : null,
      body: text,
      createdAt: new Date(),
      readAt: null,
    }
    setMessages((current) => mergeMessageRows(tandemId, current, [pending]))
    try {
      const result = await sendTandemMessage(side, tandemId, text)
      if (!result.ok) throw new Error(result.error)
      setMessages((current) =>
        mergeMessageRows(tandemId, current, [{ ...result.message, clientId: pendingId }]),
      )
    } catch {
      setMessages((current) => current.filter((message) => message.id !== pendingId))
      setBody(text)
      setFailed(true)
    } finally {
      setSending(false)
    }
  }

  const authorName = (message: MessageRow) =>
    self && isOwnMessage(message, self)
      ? labels.you
      : message.authorResidentId !== null
        ? names.client
        : names.volunteer

  return (
    <div className="flex flex-col gap-3">
      {messages.length === 0 ? (
        <p className="text-sm text-ui-muted py-4 text-center">{labels.empty}</p>
      ) : (
        <ol className="max-h-[50vh] overflow-y-auto space-y-3 pe-1">
          {messages.map((message) => {
            const mine = self !== null && isOwnMessage(message, self)
            return (
              <li key={message.id} className={mine ? 'flex justify-end' : 'flex justify-start'}>
                <div
                  className={`max-w-[85%] rounded-2xl border px-4 py-3 ${
                    mine
                      ? 'bg-brand-primary text-ui-on-accent border-brand-primary/40'
                      : 'bg-ui-surface border-ui-border-strong'
                  }`}
                >
                  <p className={`eyebrow ${mine ? 'text-ui-on-accent/80' : ''}`}>
                    {authorName(message)}
                  </p>
                  <p
                    className={`text-sm mt-1 whitespace-pre-line ${mine ? 'text-ui-on-accent' : 'text-ui-text'}`}
                  >
                    {message.body}
                  </p>
                  <p
                    className={`text-2xs mt-2 numeric ${mine ? 'text-ui-on-accent/75' : 'text-ui-muted'}`}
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

      {side && self ? (
        <form onSubmit={send} className="flex flex-col gap-2">
          <TextBox
            value={body}
            onValueChange={setBody}
            placeholder={labels.placeholder}
            maxLength={MESSAGE_BODY_MAX_LENGTH}
            rows={3}
          />
          {failed && (
            <p role="alert" className="alert-error">
              {labels.sendFailed}
            </p>
          )}
          <button
            type="submit"
            disabled={sending || !isSendableBody(body)}
            className="btn-secondary self-end min-h-[44px]"
          >
            {sending ? labels.sending : labels.send}
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      ) : null}
    </div>
  )
}
