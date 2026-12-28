import Link from 'next/link'
import { connection } from 'next/server'
import { authLabelsFor } from '@bitbaum/accountkit/auth'
import { ClaimForm } from '@/components/auth/AuthForms'
import { AuthShell } from '@/components/auth/AuthShell'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { openOnThisDevice, takeOverAccess } from '@/lib/actions/newcomer'
import { peekClaimInvite } from '@/lib/auth/claim-invites'
import { aozMethods } from '@/lib/auth/methods'
import { CLAIM_PROOF } from '@/lib/auth/shared/runtime'
import { getOwnAccount } from '@/lib/auth/shared/session'
import { getRequestTranslator } from '@/lib/i18n/request'

type Props = { searchParams: Promise<{ token?: string | string[] }> }

const LINK =
  'inline-flex items-center min-h-[44px] font-medium text-ui-text underline underline-offset-2'

/**
 * /claim?token=…: somebody takes over the account provisioned for them. The
 * link is personal and single-use (lib/auth/claim-invites.ts); looking at it
 * here does not use it up. Somebody who is signed in needs neither address nor
 * password: one button adds the access to their account. A client needs neither
 * in any case: one button opens their area on the phone in their hand.
 */
export default async function ClaimPage({ searchParams }: Props) {
  await connection()
  const [{ token }, { t, locale }] = await Promise.all([searchParams, getRequestTranslator()])
  const invited = typeof token === 'string' ? await peekClaimInvite(token) : null
  if (typeof token !== 'string' || !invited) {
    return (
      <AuthShell title={t('claim.title')} showAudienceHint={false}>
        <div className="space-y-4">
          <div className="alert-warning" role="alert">
            {t('claim.invalid')}
          </div>
          <p className="text-center text-sm">
            <Link href="/login" className={LINK}>
              {t('claim.toLogin')}
            </Link>
          </p>
        </div>
      </AuthShell>
    )
  }

  const isSignedIn = Boolean(await getOwnAccount())
  const isClient = invited.side === 'resident'
  const withAccount = (
    <ClaimForm
      labels={authLabelsFor(locale)}
      methods={aozMethods()}
      next="/"
      signInPath="/login"
      invitedEmail={invited.email}
      signInLink={
        <Link href={`/login?from=${encodeURIComponent(`/claim?token=${token}`)}`} className={LINK}>
          {t('claim.haveAccount')}
        </Link>
      }
      proof={{ kind: 'given', credential: CLAIM_PROOF.link(token) }}
    />
  )
  return (
    <AuthShell
      title={t('claim.title')}
      subtitle={isSignedIn ? t('claim.signedIn') : isClient ? undefined : t('claim.subtitle')}
      showAudienceHint={false}
    >
      <div className="space-y-4">
        <p className="text-sm font-medium text-ui-text">
          {t('claim.welcome')}
          {invited.name ? <bdi>, {invited.name}</bdi> : null}
        </p>
        {isSignedIn ? (
          <AnswerForm action={takeOverAccess.bind(null, token)} className="flex flex-col gap-4">
            <button type="submit" className="btn-primary min-h-[44px] w-full">
              {t('claim.add')}
            </button>
          </AnswerForm>
        ) : isClient ? (
          <>
            <AnswerForm action={openOnThisDevice.bind(null, token)} className="flex flex-col gap-3">
              <button type="submit" className="btn-primary min-h-[44px] w-full">
                {t('claim.openHere')}
              </button>
              <p className="text-sm text-ui-muted">{t('claim.openHereHint')}</p>
            </AnswerForm>
            <details className="border-t border-ui-border pt-2">
              <summary className={`${LINK} cursor-pointer`}>{t('claim.withEmail')}</summary>
              <p className="mb-4 text-sm text-ui-muted">{t('claim.subtitle')}</p>
              {withAccount}
            </details>
          </>
        ) : (
          withAccount
        )}
      </div>
    </AuthShell>
  )
}
