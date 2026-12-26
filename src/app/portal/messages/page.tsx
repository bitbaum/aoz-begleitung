import type { Metadata } from 'next'
import { SheetLink } from '@/components/ui/Sheet'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import { clientConversations } from '@/lib/messaging/client-desks'
import { requirePortalResident } from '@/lib/portal-auth'
import { formatZurichDateTime } from '@/lib/utils/local-time'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.messages') }
}
export const dynamic = 'force-dynamic'

/** Everyone this client can write to, one row each: whoever wrote last is on top. */
export default async function PortalMessagesPage() {
  const me = await requirePortalResident()
  const { t, locale } = await getRequestTranslator()
  const rows = await clientConversations(me)

  return (
    <PageShell>
      <PageHeader title={t('messages.title')} description={t('messages.who')} />
      <div data-guide="messages" className="sheet">
        {rows.map((row) => {
          const title = row.name ?? t(row.titleKey)
          return (
            <SheetLink
              key={row.href}
              href={row.href}
              leading={
                <span className="avatar" aria-hidden="true">
                  {title
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join('')}
                </span>
              }
              title={title}
              detail={
                <>
                  {row.name ? <span className="block">{t(row.titleKey)}</span> : null}
                  {row.last ? (
                    <span className="line-clamp-1 text-ui-text" dir="auto">
                      {row.last.mine ? `${t('messages.you')}: ` : ''}
                      {row.last.body}
                    </span>
                  ) : (
                    <span className="block">{t(row.aboutKey)}</span>
                  )}
                </>
              }
              trailing={
                row.unread > 0 ? (
                  <span className="chip chip-info">
                    {row.unread} {t('messages.unread')}
                  </span>
                ) : row.last ? (
                  <span className="numeric text-sm text-ui-muted">
                    {formatZurichDateTime(row.last.at, LOCALES[locale].intlTag)}
                  </span>
                ) : undefined
              }
            />
          )
        })}
      </div>
    </PageShell>
  )
}
