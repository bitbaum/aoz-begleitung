import type { Metadata } from 'next'
import { connection } from 'next/server'
import { notFound, redirect } from 'next/navigation'
import { AuthShell } from '@/components/auth/AuthShell'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { startAsClient } from '@/lib/actions/newcomer'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { getOwnAccount } from '@/lib/auth/shared/session'
import { getRequestTranslator } from '@/lib/i18n/request'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('start.title') }
}

/** /start: signed in, with nothing to open yet. One name, one button, and the portal is theirs. */
export default async function StartPage() {
  await connection()
  if (!sharedAuthEnabled()) notFound()
  const own = await getOwnAccount()
  if (!own) redirect('/login?from=/start')
  if (own.identities.staff) redirect('/')
  if (own.identities.resident) redirect('/portal')
  const { t } = await getRequestTranslator()
  return (
    <AuthShell title={t('start.title')} subtitle={t('start.intro')} showAudienceHint={false}>
      <AnswerForm action={startAsClient} failed={t('start.failed')} className="flex flex-col gap-4">
        <label className="block">
          <span className="label">{t('start.name')}</span>
          <input
            name="name"
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
            className="input min-h-[44px] w-full"
          />
        </label>
        <button type="submit" className="btn-primary min-h-[44px] w-full">
          {t('start.open')}
        </button>
      </AnswerForm>
      <p className="mt-6 text-sm text-ui-muted">{t('start.team')}</p>
      <form action="/api/portal/logout" method="POST" className="mt-2">
        <button type="submit" className="btn-ghost">
          {t('nav.logout')}
        </button>
      </form>
    </AuthShell>
  )
}
