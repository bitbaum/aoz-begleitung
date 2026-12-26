import Link from 'next/link'
import {
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Handshake,
  MessageSquare,
  TriangleAlert,
} from 'lucide-react'
import { SheetLink } from '@/components/ui/Sheet'
import { isAvailable } from '@/lib/config/brand'
import { getRequestTranslator } from '@/lib/i18n/request'
import type { MessageKey } from '@/lib/i18n'

/** What a client opens most, as an app shows it: an icon and one word. */
const SHORTCUTS = [
  { href: '/portal/messages', labelKey: 'nav.messages', icon: MessageSquare },
  { href: '/portal/report', labelKey: 'nav.report', icon: TriangleAlert },
  { href: '/portal/opportunities', labelKey: 'nav.opportunities', icon: Handshake },
  { href: '/portal/learning', labelKey: 'dashboard.quickLearning', icon: GraduationCap },
  { href: '/portal/agenda', labelKey: 'nav.agenda', icon: CalendarDays },
  { href: '/portal/unterlagen', labelKey: 'nav.documents', icon: FileText },
] as const satisfies ReadonlyArray<{ href: string; labelKey: MessageKey; icon: unknown }>

/**
 * The shortcuts of the portal home. With chores open the page shows the chores
 * themselves; with none it says so here, because on a quiet day «nothing is
 * open» is worth reading, and it must be true: only for somebody with a flat.
 */
export async function PortalQuickActions({ nothingDue }: { nothingDue: boolean }) {
  const { t } = await getRequestTranslator()

  return (
    <section className="space-y-3">
      {nothingDue && (
        <div className="sheet">
          <SheetLink
            href="/portal/chores"
            leading={
              <span className="icon-container shrink-0" aria-hidden="true">
                <ClipboardCheck className="h-5 w-5" />
              </span>
            }
            title={t('dashboard.nothingDue')}
            detail={t('dashboard.nothingDueDesc')}
          />
        </div>
      )}
      <ul className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
        {SHORTCUTS.filter(({ href }) => isAvailable(href)).map(({ href, labelKey, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex h-full min-h-[92px] flex-col items-center justify-center gap-2 rounded-lg bg-ui-surface px-1.5 py-3 text-center text-[0.8125rem] font-medium leading-tight text-ui-text transition-colors hover:bg-action-soft"
            >
              <Icon className="h-6 w-6 shrink-0 text-action" aria-hidden="true" />
              <span className="max-w-full hyphens-auto break-words">{t(labelKey)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
