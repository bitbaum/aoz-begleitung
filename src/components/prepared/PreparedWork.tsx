'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { FileText, Mail, Send, Sparkles } from 'lucide-react'
import { AiBadge } from '@/components/ai/AiBadge'
import { TextBox } from '@/components/ui/TextBox'
import { showToast } from '@/components/ui/Toast'
import {
  markPreparedSent,
  rewritePrepared,
  sendPrepared,
  type PreparedAnswer,
} from '@/lib/actions/prepared'
import { mailtoHref } from '@/lib/prepared/mails'
import type { Prepared } from '@/lib/prepared/types'
import { DRAFT_WISH_LABELS, type DraftWish } from '@/lib/prepared/wishes'
import { SuggestedPlaces } from './SuggestedPlaces'

const FAILED = 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.'

/**
 * The work of one step, already done: read it, change it, say yes. Keyed by
 * its step, so the next step never inherits the text of the one before.
 */
export function PreparedWork({ prepared }: { prepared: Prepared }) {
  return (
    <div data-guide="prepared" className="space-y-3 rounded-lg bg-ui-surface p-4 sm:p-5">
      {prepared.kind === 'places' ? (
        <>
          <Heading>Diese Plätze passen zu {prepared.to}</Heading>
          <SuggestedPlaces residentId={prepared.residentId} places={prepared.places} />
        </>
      ) : prepared.kind === 'mail' ? (
        <PreparedMail key={prepared.stepId} prepared={prepared} />
      ) : (
        <PreparedMessage key={prepared.stepId} prepared={prepared} />
      )}
    </div>
  )
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <div>
      <p className="text-sm text-ui-muted">Schon vorbereitet</p>
      <h3 className="font-semibold text-ui-text">{children}</h3>
    </div>
  )
}

function PreparedMessage({ prepared }: { prepared: Extract<Prepared, { kind: 'message' }> }) {
  const [text, setText] = useState(prepared.text)
  // The translation belongs to exactly one German text; another text has none.
  const [pair, setPair] = useState({
    text: prepared.text,
    translation: prepared.translation?.text ?? null,
  })
  const { error, pending, run } = useAnswer()
  const translation = text.trim() === pair.text.trim() ? pair.translation : null
  const language = prepared.translation

  return (
    <>
      <Heading>
        {prepared.asked.length > 0 ? 'Antwort' : 'Nachricht'} an {prepared.to}
      </Heading>
      {prepared.asked.map((asked, index) => (
        <blockquote key={index} className="rounded-md bg-ui-subtle p-3 text-sm text-ui-text">
          {asked}
        </blockquote>
      ))}
      <TextBox
        label="Ihr Text"
        value={text}
        rows={prepared.text ? 7 : 4}
        onChange={(event) => setText(event.target.value)}
      />
      {language &&
        (translation ? (
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-action">
              {`Geht auch auf ${language.name} mit`}
            </summary>
            <p
              lang={language.locale}
              dir={language.dir}
              className="whitespace-pre-line rounded-md bg-ui-subtle p-3 text-sm text-ui-text"
            >
              {translation}
            </p>
          </details>
        ) : (
          <p className="text-sm text-ui-muted">
            Sie haben den Text geändert. Die Übersetzung geht deshalb nicht mit.{' '}
            <button
              type="button"
              className="btn-ghost px-2"
              onClick={() => {
                setText(prepared.text)
                setPair({ text: prepared.text, translation: language.text })
              }}
            >
              Vorbereiteten Text zurückholen
            </button>
          </p>
        ))}
      {prepared.ai && (
        <AiWishes
          stepId={prepared.stepId}
          text={text}
          answers={prepared.asked.length > 0}
          onText={(next, translated) => {
            setText(next)
            setPair({ text: next, translation: translated })
          }}
        />
      )}
      <div data-guide="prepared-send" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          className="btn-primary"
          disabled={pending || !text.trim()}
          onClick={() =>
            run(() =>
              sendPrepared({
                stepId: prepared.stepId,
                text,
                ...(translation ? { translation } : {}),
              }),
            )
          }
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {pending ? 'Wird gesendet …' : 'Senden'}
        </button>
        {prepared.also && <span className="text-sm text-ui-muted">{prepared.also}</span>}
      </div>
      <Refusal error={error} />
    </>
  )
}

function PreparedMail({ prepared }: { prepared: Extract<Prepared, { kind: 'mail' }> }) {
  const [text, setText] = useState(prepared.text)
  const { error, pending, run } = useAnswer()

  return (
    <>
      <Heading>E-Mail an {prepared.toName}</Heading>
      <p className="text-sm text-ui-text">
        <span className="text-ui-muted">Betreff:</span> {prepared.subject}
      </p>
      <TextBox
        label="Ihr Text"
        value={text}
        rows={9}
        onChange={(event) => setText(event.target.value)}
      />
      {prepared.ai && (
        <AiWishes stepId={prepared.stepId} text={text} answers={false} onText={setText} />
      )}
      <ol data-guide="prepared-send" className="space-y-2">
        {prepared.cvHref && (
          <li>
            <a href={prepared.cvHref} target="_blank" className="btn-outline w-full sm:w-auto">
              <FileText className="h-4 w-4" aria-hidden="true" />
              Lebenslauf herunterladen
            </a>
          </li>
        )}
        <li>
          <a
            href={mailtoHref(prepared.to, { subject: prepared.subject, text })}
            className="btn-primary w-full sm:w-auto"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            In Ihrem Mailprogramm öffnen
          </a>
          {!prepared.to && (
            <p className="mt-1 text-sm text-ui-muted">Die Adresse setzen Sie dort ein.</p>
          )}
        </li>
        <li>
          <button
            type="button"
            className="btn-outline w-full sm:w-auto"
            disabled={pending}
            onClick={() => run(() => markPreparedSent(prepared.stepId))}
          >
            {pending ? 'Wird eingetragen …' : prepared.sentLabel}
          </button>
        </li>
      </ol>
      <Refusal error={error} />
    </>
  )
}

function AiWishes({
  stepId,
  text,
  answers,
  onText,
}: {
  stepId: string
  text: string
  /** Whether there is something of the client's to answer. */
  answers: boolean
  onText: (text: string, translation: string | null) => void
}) {
  const [busy, setBusy] = useState<DraftWish | null>(null)
  const [error, setError] = useState<string | null>(null)
  const wishes: DraftWish[] = [
    ...(answers ? (['answer'] as const) : []),
    ...(text.trim() ? (['simpler', 'shorter', 'warmer'] as const) : []),
  ]
  const ask = async (wish: DraftWish) => {
    setBusy(wish)
    setError(null)
    try {
      const result = await rewritePrepared({ stepId, wish, text })
      if (result.ok) onText(result.text, result.translation)
      else setError(result.error)
    } catch {
      setError(FAILED)
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-ui-muted" aria-hidden="true" />
        {wishes.map((wish) => (
          <button
            key={wish}
            type="button"
            className="btn-ghost px-3"
            disabled={busy !== null}
            onClick={() => ask(wish)}
          >
            {busy === wish ? 'Schreibt …' : DRAFT_WISH_LABELS[wish]}
          </button>
        ))}
        <AiBadge />
      </div>
      <Refusal error={error} />
    </div>
  )
}

function useAnswer() {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  // What is done makes room for the next thing at once, so it is confirmed in
  // a toast and not in a place that is about to go.
  const run = (action: () => Promise<PreparedAnswer>) =>
    start(async () => {
      try {
        const answer = await action()
        setError(answer.ok ? null : answer.error)
        if (answer.ok) showToast('success', answer.message)
      } catch {
        setError(FAILED)
      }
    })
  return { error, pending, run }
}

function Refusal({ error }: { error: string | null }) {
  return (
    error && (
      <p role="alert" className="alert-error text-sm">
        {error}
      </p>
    )
  )
}
