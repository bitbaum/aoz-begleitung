'use client'

import { useEffect, useState, FormEvent, Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { AuthShell, AuthSuccess } from '@/components/auth/AuthShell'
import { CLAIM_LABELS, LOGIN_LABELS, REGISTER_LABELS } from '@/lib/constants/labels'

type ClaimState =
  | { status: 'checking' }
  | { status: 'invalid'; message: string }
  | { status: 'ready'; name: string }
  | { status: 'loading'; name: string }
  | { status: 'error'; name: string; message: string }
  | { status: 'success' }
  | { status: 'next'; message: string; toLogin: boolean }

type ClaimPeek = {
  success: boolean
  data?: { name: string; email?: string | null }
  error?: string
}

/** AccountKit ClaimForm's email field id. */
export const ACCOUNTKIT_CLAIM_EMAIL = 'acct-claim-email'

/**
 * Put `value` into a React-controlled input that is not ours: the native
 * setter plus a bubbling `input` event, which the owning component's onChange
 * reads, so its state follows. Leaves a field that already holds text alone.
 */
export function prefillInput(id: string, value: string): boolean {
  const input = document.getElementById(id)
  if (!(input instanceof HTMLInputElement) || input.value) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
}

/**
 * /claim?token=… — a colleague takes over the account provisioned for them.
 * The link is personal and single-use; see lib/auth/claim-invites.ts.
 */
function ClaimFormLegacy({
  accountkit,
  subtitle = CLAIM_LABELS.subtitle,
}: {
  accountkit?: ReactNode
  subtitle?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token') || ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [state, setState] = useState<ClaimState>({ status: 'checking' })
  const [invitedEmail, setInvitedEmail] = useState<string | null>(null)
  // AccountKit's ClaimForm has no initial-email prop (accountkit 0.32), so its
  // field is filled the way a person would fill it. Only into an empty field.
  useEffect(() => {
    if (invitedEmail) prefillInput(ACCOUNTKIT_CLAIM_EMAIL, invitedEmail)
  }, [invitedEmail, state.status])

  useEffect(() => {
    if (!token) {
      setState({ status: 'invalid', message: CLAIM_LABELS.invalid })
      return
    }
    let cancelled = false
    fetch(`/api/auth/claim?token=${encodeURIComponent(token)}`)
      .then((response) => response.json())
      .then((body: ClaimPeek) => {
        if (cancelled) return
        if (body.success && body.data) {
          setState({ status: 'ready', name: body.data.name })
          // The invitation went to this address: fill it in, still editable.
          if (body.data.email) {
            const invited = body.data.email
            setInvitedEmail(invited)
            setEmail((current) => current || invited)
          }
        } else setState({ status: 'invalid', message: body.error || CLAIM_LABELS.invalid })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'invalid', message: LOGIN_LABELS.error.generic })
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const name = 'name' in state ? state.name : ''

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setState({ status: 'loading', name })
    try {
      const response = await fetch('/api/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, email: email.trim(), password }),
      })
      const data = await response.json()
      if (response.status === 410) {
        setState({ status: 'invalid', message: data.error || CLAIM_LABELS.invalid })
        return
      }
      if (!data.success) {
        setState({ status: 'error', name, message: data.error || LOGIN_LABELS.error.generic })
        return
      }
      if (data.verifyEmail || data.signIn) {
        setState({
          status: 'next',
          message: data.verifyEmail ? REGISTER_LABELS.checkMail : REGISTER_LABELS.linkedSignIn,
          toLogin: data.signIn === true,
        })
        return
      }
      setState({ status: 'success' })
      setTimeout(() => {
        router.push(data.type === 'resident' ? '/portal' : '/')
        router.refresh()
      }, 1000)
    } catch {
      setState({ status: 'error', name, message: LOGIN_LABELS.error.generic })
    }
  }

  return (
    <AuthShell title={CLAIM_LABELS.title} subtitle={subtitle} showAudienceHint={false}>
      {state.status === 'checking' ? (
        <p className="text-center text-sm text-ui-muted" role="status">
          {CLAIM_LABELS.checking}
        </p>
      ) : state.status === 'invalid' ? (
        <div className="space-y-4">
          <div className="alert-warning" role="alert">
            {state.message}
          </div>
          <p className="text-center text-sm">
            <Link href="/login" className="font-medium text-ui-text underline underline-offset-2">
              {CLAIM_LABELS.toLogin}
            </Link>
          </p>
        </div>
      ) : state.status === 'next' ? (
        <div className="space-y-4">
          <AuthSuccess message={state.message} />
          {state.toLogin && (
            <p className="text-center text-sm">
              <Link href="/login" className="font-medium text-ui-text underline underline-offset-2">
                {REGISTER_LABELS.toLogin}
              </Link>
            </p>
          )}
        </div>
      ) : state.status === 'success' ? (
        <AuthSuccess message={REGISTER_LABELS.success} detail={LOGIN_LABELS.success.redirecting} />
      ) : accountkit ? (
        <div className="space-y-4">
          <p className="text-sm font-medium text-ui-text">{CLAIM_LABELS.greeting(name)}</p>
          {accountkit}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm font-medium text-ui-text">{CLAIM_LABELS.greeting(name)}</p>
          {state.status === 'error' && (
            <div className="alert-error" role="alert" aria-live="polite">
              {state.message}
            </div>
          )}
          <div>
            <label htmlFor="email" className="label">
              {CLAIM_LABELS.email}
            </label>
            <input
              type="email"
              id="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              autoFocus={!invitedEmail}
              className="input"
            />
          </div>
          <div>
            <label htmlFor="password" className="label">
              {CLAIM_LABELS.password}
            </label>
            <input
              type="password"
              id="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
              className="input"
            />
          </div>
          <Button
            type="submit"
            disabled={state.status === 'loading'}
            className="w-full disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {state.status === 'loading' ? CLAIM_LABELS.submitting : CLAIM_LABELS.submit}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

/**
 * /claim?token=…: the link is checked first and greets the colleague by name.
 * With the shared runtime, `accountkit` is AccountKit's ClaimForm for this
 * link and takes the place of the legacy form below.
 */
export function ClaimScreen(props: { accountkit?: ReactNode; subtitle?: string }) {
  return (
    <Suspense>
      <ClaimFormLegacy {...props} />
    </Suspense>
  )
}
