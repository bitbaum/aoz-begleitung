import Link from 'next/link'
import { connection } from 'next/server'
import { authLabelsFor } from '@bitbaum/accountkit/auth'
import { ClaimForm } from '@/components/auth/AuthForms'
import { aozMethods } from '@/lib/auth/methods'
import { CLAIM_PROOF, sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { takeOverAccess } from '@/lib/actions/newcomer'
import { getOwnAccount } from '@/lib/auth/shared/session'
import { CLAIM_LABELS } from '@/lib/constants/labels'
import { ClaimScreen } from './ClaimScreen'

type Props = { searchParams: Promise<{ token?: string }> }

/**
 * /claim?token=…: a colleague takes over the account provisioned for them.
 * The link is checked and greets them by name; with the shared runtime the
 * form is AccountKit's ClaimForm for this link (AOZ's provisioning takes the
 * link once). Somebody who is signed in needs neither address nor password: one
 * button adds the access to their account.
 */
export default async function ClaimPage({ searchParams }: Props) {
  await connection()
  const { token } = await searchParams
  if (sharedAuthEnabled() && token && (await getOwnAccount())) {
    return (
      <ClaimScreen
        subtitle={CLAIM_LABELS.signedIn}
        accountkit={
          <AnswerForm action={takeOverAccess.bind(null, token)} className="flex flex-col gap-4">
            <button type="submit" className="btn-primary min-h-[44px] w-full">
              {CLAIM_LABELS.addToAccount}
            </button>
          </AnswerForm>
        }
      />
    )
  }
  const accountkit =
    sharedAuthEnabled() && token ? (
      <ClaimForm
        labels={authLabelsFor('de')}
        methods={aozMethods()}
        next="/"
        signInPath="/login"
        signInLink={
          <Link
            href={`/login?from=${encodeURIComponent(`/claim?token=${token}`)}`}
            className="inline-flex items-center min-h-[44px] font-medium text-ui-text underline underline-offset-2"
          >
            {CLAIM_LABELS.haveAccount}
          </Link>
        }
        proof={{ kind: 'given', credential: CLAIM_PROOF.link(token) }}
      />
    ) : undefined
  return <ClaimScreen accountkit={accountkit} />
}
