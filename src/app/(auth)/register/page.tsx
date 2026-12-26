import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { authLabelsFor } from '@bitbaum/accountkit/auth'
import { SignUpForm } from '@/components/auth/AuthForms'
import { AuthShell } from '@/components/auth/AuthShell'
import { aozMethods } from '@/lib/auth/methods'
import { getSharedSession } from '@/lib/auth/shared/session'
import { getRequestTranslator } from '@/lib/i18n/request'

/**
 * Anybody makes their own account (owner, 2026-12-26), on AccountKit's sign-up
 * form, and begins at `/start`. It opens nothing that already exists: a file
 * the team keeps, or a place in the team, is still reached only through a
 * personal link (`/claim?token=…`).
 */
export default async function RegisterPage() {
  await connection()
  if (await getSharedSession()) redirect('/start')
  const { locale, t } = await getRequestTranslator()
  const labels = authLabelsFor(locale)
  return (
    <AuthShell title={t('register.title')} subtitle={t('register.intro')} showAudienceHint={false}>
      <SignUpForm
        labels={labels}
        methods={aozMethods()}
        next="/start"
        signUpPath="/register"
        signInPath="/login"
        signInLink={
          <Link
            href="/login"
            className="inline-flex items-center min-h-[44px] font-medium text-ui-text underline underline-offset-2"
          >
            {labels.signIn}
          </Link>
        }
      />
    </AuthShell>
  )
}
