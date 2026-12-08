import type { Metadata } from 'next'
import { connection } from 'next/server'
import { AuthShell } from '@/components/auth/AuthShell'
import { Button } from '@/components/ui/Button'
import { getRequestTranslator } from '@/lib/i18n/request'
import { readUnsubscribeToken } from '@/lib/notifications/unsubscribe'

export const metadata: Metadata = { robots: { index: false, follow: false } }

type Props = { searchParams: Promise<{ t?: string; done?: string }> }

/**
 * /abmelden?t=… — where an unsubscribe link in a personal mail lands. It ASKS
 * before acting (a button), because mail scanners open every link; the mail
 * client's own one-click button posts to the API directly.
 */
export default async function UnsubscribePage({ searchParams }: Props) {
  await connection()
  const { t } = await getRequestTranslator()
  const { t: token = '', done } = await searchParams
  const valid = done === '1' || readUnsubscribeToken(token) !== null
  return (
    <AuthShell title={t('unsubscribe.title')}>
      {done === '1' ? (
        <div className="alert-success" role="status">
          {t('unsubscribe.done')}
        </div>
      ) : !valid ? (
        <div className="alert-warning" role="alert">
          {t('unsubscribe.invalid')}
        </div>
      ) : (
        <form action="/api/notifications/unsubscribe" method="POST" className="flex flex-col gap-4">
          <p className="text-sm text-ui-text">{t('unsubscribe.confirm')}</p>
          <input type="hidden" name="t" value={token} />
          <input type="hidden" name="confirm" value="1" />
          <Button type="submit" className="w-full">
            {t('unsubscribe.button')}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
