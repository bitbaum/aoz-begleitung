import { Suspense } from 'react'
import { authLabelsFor } from '@bitbaum/accountkit/auth'
import { AuthShell } from '@/components/auth/AuthShell'
import { SignInForm } from '@/components/auth/AuthForms'
import { aozMethods } from '@/lib/auth/methods'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { loginPath, type PublicLocaleId } from '@/lib/config/public-locales'
import { LOGIN_COPY } from '@/lib/constants/labels'
import { LoginForm } from './LoginForm'

export type LoginSearchParams = { from?: string; error?: string; verified?: string }

/** Only a same-origin path, never `//host` or a full URL. */
function landing(from: string | undefined): string {
  return from && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/\\')
    ? from
    : '/'
}

/**
 * Sign-in, in one public language. With AUTH_RUNTIME=accountkit it is
 * AccountKit's SignInForm with the methods this deployment offers (Google via
 * the shared sign-in broker, email + password, sign-in link, passkeys). There
 * is NO code door: login codes were retired as a way in (2026-12) and a person
 * without an account gets a personal claim link instead. It lands on `from`, or on `/`, which
 * sends staff to their dashboard and residents to the portal (proxy.ts).
 * Without the shared runtime the legacy screen answers, in German.
 *
 * `signInPath` is this language's own sign-in URL, so AccountKit's error and
 * magic-link returns come back to the page the reader was on, in their
 * language, rather than to German `/login`.
 */
export function LoginScreen({
  locale,
  searchParams,
}: {
  locale: PublicLocaleId
  searchParams: LoginSearchParams
}) {
  if (!sharedAuthEnabled()) {
    return (
      <Suspense>
        <LoginForm />
      </Suspense>
    )
  }
  const { from, error, verified } = searchParams
  const copy = LOGIN_COPY[locale]
  return (
    <AuthShell title={copy.title} subtitle={copy.subtitle} locale={locale}>
      <div className="space-y-4">
        {verified === '1' && !error && (
          <div className="alert-success" role="status">
            {copy.emailVerified}
          </div>
        )}
        {verified !== undefined && error && (
          <div className="alert-warning" role="status">
            {copy.emailVerifyFailed}
          </div>
        )}
        {/* AccountKit renders `<p>{labels.noAccount} {signUpLink}</p>`. AOZ has no
            sign-up page (a person gets a claim link), so its sentence goes in as
            `noAccount` and the slot stays empty: passing a <p> here nested it in
            AccountKit's <p>, which is invalid HTML and threw React hydration
            error #418 on every load (2026-12-08). */}
        <SignInForm
          labels={{ ...authLabelsFor(locale), noAccount: copy.noAccount }}
          methods={aozMethods()}
          next={landing(from)}
          signInPath={loginPath(locale)}
          initialError={Boolean(error) && verified === undefined}
          signUpLink={null}
        />
      </div>
      <p className="mt-6 text-center text-xs text-ui-muted">{copy.help}</p>
    </AuthShell>
  )
}
