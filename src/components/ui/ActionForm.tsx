'use client'

import { useActionState } from 'react'

export type ActionState = { ok?: boolean; error?: string }

/**
 * A small form whose server action can refuse. The refusal is shown under the
 * button in the reader's language; a plain `<form action>` swallows it.
 */
export function ActionForm({
  action,
  fields = {},
  errors,
  fallbackError,
  className,
  children,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>
  /** Hidden values sent along. */
  fields?: Record<string, string>
  /** Words per error code. */
  errors: Record<string, string>
  fallbackError: string
  className?: string
  children: React.ReactNode
}) {
  const [state, formAction] = useActionState(action, {})
  return (
    <form action={formAction} className={className}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      {state.error ? (
        <p role="alert" className="mt-2 text-sm text-status-error-text">
          {errors[state.error] ?? fallbackError}
        </p>
      ) : null}
    </form>
  )
}
