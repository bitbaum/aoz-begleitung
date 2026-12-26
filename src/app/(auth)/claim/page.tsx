import Link from 'next/link'
import { connection } from 'next/server'
import { authLabelsFor } from '@bitbaum/accountkit/auth'
import { ClaimForm } from '@/components/auth/AuthForms'
import { AuthShell } from '@/components/auth/AuthShell'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { takeOverAccess } from '@/lib/actions/newcomer'
import { peekClaimInvite } from '@/lib/auth/claim-invites'
import { aozMethods } from '@/lib/auth/methods'
import { CLAIM_PROOF } from '@/lib/auth/shared/runtime'
import { getOwnAccount } from '@/lib/auth/shared/session'
import { CLAIM_LABELS } from '@/lib/constants/labels'

type Props = { searchParams: Promise<{ token?: string | string[] }> }

const LINK =
  'inline-flex items-center min-h-[44px] font-medium text-ui-text underline underline-offset-2'

/**
 * /claim?token=…: somebody takes over the account provisioned for them. The
 * link is personal and single-use (lib/auth/claim-invites.ts); looking at it
 * here does not use it up. Somebody who is signed in needs neither address nor
 * password: one button adds the access to their account.
 */
export default async function ClaimPage({ searchParams }: Props) {
  await connection()
  const { token } = await searchParams
  const invited = typeof token === 'string' ? await peekClaimInvite(token) : null
  if (typeof token !== 'string' || !invited) {
    return (
      <AuthShell title={CLAIM_LABELS.title} showAudienceHint={false}>
        <div className="space-y-4">
          <div className="alert-warning" role="alert">
            {CLAIM_LABELS.invalid}
          </div>
          <p className="text-center text-sm">
            <Link href="/login" className={LINK}>
              {CLAIM_LABELS.toLogin}
            </Link>
          </p>
        </div>
      </AuthShell>
    )
  }

  const isSignedIn = Boolean(await getOwnAccount())
  return (
    <AuthShell
      title={CLAIM_LABELS.title}
      subtitle={isSignedIn ? CLAIM_LABELS.signedIn : CLAIM_LABELS.subtitle}
      showAudienceHint={false}
    >
      <div className="space-y-4">
        <p className="text-sm font-medium text-ui-text">{CLAIM_LABELS.greeting(invited.name)}</p>
        {isSignedIn ? (
          <AnswerForm action={takeOverAccess.bind(null, token)} className="flex flex-col gap-4">
            <button type="submit" className="btn-primary min-h-[44px] w-full">
              {CLAIM_LABELS.addToAccount}
            </button>
          </AnswerForm>
        ) : (
          <ClaimForm
            labels={authLabelsFor('de')}
            methods={aozMethods()}
            next="/"
            signInPath="/login"
            invitedEmail={invited.email}
            signInLink={
              <Link
                href={`/login?from=${encodeURIComponent(`/claim?token=${token}`)}`}
                className={LINK}
              >
                {CLAIM_LABELS.haveAccount}
              </Link>
            }
            proof={{ kind: 'given', credential: CLAIM_PROOF.link(token) }}
          />
        )}
      </div>
    </AuthShell>
  )
}
