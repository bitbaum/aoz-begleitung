'use client'

import { createContext, useContext, useState, useTransition, type ReactNode } from 'react'

const FormPending = createContext(false)

/** Is the form around this button on its way? Its buttons turn and wait. */
export const useAnswerPending = () => useContext(FormPending)

/** What the actions of this product answer with. */
export type FormAnswer = {
  success?: boolean
  ok?: boolean
  error?: string
  message?: string
} | void

/**
 * A form that says what came of it. A plain `<form action>` drops what the
 * action returns, so a refusal looked like a button that does nothing. Here
 * the answer is shown under the fields, and a refusal keeps what was typed.
 */
export function AnswerForm({
  action,
  done,
  failed = 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.',
  resetOnDone = false,
  onDone,
  className,
  id,
  children,
}: {
  action: (formData: FormData) => Promise<FormAnswer>
  /** Said after success, unless the action brings its own message. */
  done?: string
  /** Said after a refusal without a reason. */
  failed?: string
  resetOnDone?: boolean
  onDone?: () => void
  className?: string
  /** For a control outside the form that fills its fields. */
  id?: string
  children: ReactNode
}) {
  const [answer, setAnswer] = useState<{ ok: boolean; text?: string } | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      id={id}
      className={className}
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault()
        if (pending) return
        const form = event.currentTarget
        const data = new FormData(form)
        start(async () => {
          const result = await action(data)
          const refused =
            result && (Boolean(result.error) || result.success === false || result.ok === false)
          setAnswer(
            refused
              ? { ok: false, text: result.error ?? failed }
              : { ok: true, text: result?.message ?? done },
          )
          if (refused) return
          if (resetOnDone) form.reset()
          onDone?.()
        })
      }}
    >
      <FormPending.Provider value={pending}>{children}</FormPending.Provider>
      {answer?.text && (
        <p
          role={answer.ok ? 'status' : 'alert'}
          className={answer.ok ? 'text-sm text-ui-muted' : 'alert-error'}
        >
          {answer.text}
        </p>
      )}
    </form>
  )
}
