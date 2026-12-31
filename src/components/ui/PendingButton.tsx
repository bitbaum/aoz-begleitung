'use client'

import clsx from 'clsx'
import { Loader2 } from 'lucide-react'
import { useFormStatus } from 'react-dom'
import { useAnswerPending } from './AnswerForm'

/**
 * The button of a form that says "I heard you" without a word: while the form
 * is on its way it turns, and a second tap does nothing. It keeps its own
 * label, so it needs no text in any language. Give it the look as `className`.
 */
export function PendingButton({
  children,
  className = 'btn-primary',
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'>) {
  const sending = useFormStatus().pending
  const pending = useAnswerPending() || sending
  return (
    <button
      {...rest}
      type="submit"
      disabled={pending || rest.disabled}
      aria-busy={pending || undefined}
      className={clsx(className, 'disabled:cursor-not-allowed disabled:opacity-60')}
    >
      {pending ? (
        <Loader2 className="mr-2 inline h-4 w-4 animate-spin align-[-2px]" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  )
}
