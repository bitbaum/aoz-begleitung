'use client'

import {
  AccountPanel as SharedAccountPanel,
  ClaimForm as SharedClaimForm,
  PasswordRecoveryForm,
  SignInForm as SharedSignInForm,
  SignUpForm as SharedSignUpForm,
  type AuthClasses,
  type ClaimProof,
} from '@bitbaum/accountkit/auth/react'
// Types only: the runtime half of this entry point pulls in node:crypto.
import type { AuthLabels, SignInMethods } from '@bitbaum/accountkit/auth'
import { useEffect, type ComponentProps, type ReactNode } from 'react'
import { authClient } from '@/lib/auth/client'

/** AccountKit's shared forms in AOZ's component classes (src/app/globals.css). */
export const AUTH_CLASSES: Partial<AuthClasses> = {
  stack: 'flex flex-col gap-4',
  field: 'flex flex-col gap-1.5',
  label: 'label',
  input: 'input',
  inputWrap: 'relative flex items-center',
  reveal: 'btn-icon absolute right-0',
  hint: 'text-xs text-ui-muted',
  notice: 'alert-info',
  error: 'alert-error',
  button: 'btn-primary w-full',
  buttonQuiet: 'btn-outline w-full',
  link: 'inline-flex items-center min-h-[44px] font-medium text-ui-text underline underline-offset-2',
  divider: 'eyebrow text-center',
  check: 'flex items-center gap-2 min-h-[44px] text-sm text-ui-text',
  section: 'card flex flex-col gap-4',
  sectionTitle: 'text-base font-semibold text-ui-text',
}

type Common = {
  labels: AuthLabels
  methods: SignInMethods
  /** Where to land after signing in. */
  next: string
  /** The sign-in page: where a failed round trip returns. */
  signInPath: string
}

export function SignInForm(
  props: Common & { initialError: boolean; signUpLink: ReactNode },
) {
  return <SharedSignInForm {...props} client={authClient} classes={AUTH_CLASSES} moreWays={false} />
}

export function SignUpForm(props: Common & { signUpPath: string; signInLink: ReactNode }) {
  return <SharedSignUpForm {...props} client={authClient} classes={AUTH_CLASSES} moreWays={false} />
}

/** The id AccountKit gives the claim form's address field. */
const CLAIM_EMAIL_FIELD = 'acct-claim-email'

/**
 * Put `value` into a React-controlled input that is not ours: the native
 * setter plus a bubbling `input` event, which the owning component's onChange
 * reads, so its state follows. Leaves a field that already holds text alone.
 */
function prefillInput(id: string, value: string): void {
  const input = document.getElementById(id)
  if (!(input instanceof HTMLInputElement) || input.value) return
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * Taking over an account with a claim link: an address and a first password.
 * `invitedEmail` is where the invitation went. It is filled in and stays
 * editable; AccountKit's form has no prop for it.
 */
export function ClaimForm({
  invitedEmail,
  ...props
}: Common & { signInLink: ReactNode; proof: ClaimProof; invitedEmail: string | null }) {
  useEffect(() => {
    if (invitedEmail) prefillInput(CLAIM_EMAIL_FIELD, invitedEmail)
  }, [invitedEmail])
  return <SharedClaimForm {...props} client={authClient} classes={AUTH_CLASSES} />
}

export function RecoveryForm(
  props: Pick<
    ComponentProps<typeof PasswordRecoveryForm>,
    'methods' | 'next' | 'onBack' | 'labels' | 'signInPath'
  >,
) {
  return <PasswordRecoveryForm {...props} client={authClient} classes={AUTH_CLASSES} />
}

export function AccountPanel(
  props: Pick<
    ComponentProps<typeof SharedAccountPanel>,
    | 'user'
    | 'linked'
    | 'methods'
    | 'accountPath'
    | 'homePath'
    | 'labels'
    | 'deletion'
    | 'ownProfile'
  >,
) {
  return (
    <SharedAccountPanel {...props} client={authClient} classes={AUTH_CLASSES} moreWays={false} />
  )
}
