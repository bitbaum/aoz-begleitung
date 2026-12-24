import { ChevronRight } from 'lucide-react'
import { SheetLink } from '@/components/ui/Sheet'
import { openNotice } from '@/lib/actions/notices'
import { CLIENT_NOTICES, type ClientNoticeKind } from '@/lib/config/client-notices'
import type { Translator } from '@/lib/i18n'

/**
 * "New for you": what the team answered or decided, and a tandem that waits.
 * One line per kind; opening it marks it read. Nothing new, nothing shown.
 */
export function PortalNewsSheet({
  t,
  notices,
  tandemWaiting,
  trialsDue,
}: {
  t: Translator
  notices: { id: string; kind: ClientNoticeKind }[]
  tandemWaiting: number
  /** Places they started at that ask "how is it going?". */
  trialsDue: number
}) {
  const perKind = [...new Map(notices.map((notice) => [notice.kind, notice])).values()]
  if (perKind.length + tandemWaiting + trialsDue === 0) return null
  return (
    <section aria-labelledby="home-news">
      <h2 id="home-news" className="mb-3 text-lg font-semibold text-ui-text">
        {t('notice.title')}
      </h2>
      <div className="sheet">
        {tandemWaiting > 0 ? (
          <SheetLink href="/portal/tandem" title={t('tandem.homeWaiting')} />
        ) : null}
        {trialsDue > 0 ? (
          <SheetLink href="/portal/opportunities" title={t('notice.trial')} />
        ) : null}
        {perKind.map((notice) => (
          <form key={notice.id} action={openNotice}>
            <input type="hidden" name="id" value={notice.id} />
            <button type="submit" className="sheet-row w-full text-start">
              <span className="min-w-0 flex-1 font-medium leading-snug text-ui-text">
                {t(CLIENT_NOTICES[notice.kind].textKey)}
              </span>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-ui-border-strong rtl:rotate-180"
                aria-hidden="true"
              />
            </button>
          </form>
        ))}
      </div>
    </section>
  )
}
