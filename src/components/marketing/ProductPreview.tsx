import { ChevronRight, Languages } from 'lucide-react'
import { NAV_ICONS, portalTabItems, visibleMegaMenuGroups } from '@/lib/config/navigation'
import { BRAND, isAvailable } from '@/lib/config/brand'
import { WIDEST_CAPABILITIES } from '@/lib/auth/role-policy'
import { createTranslator } from '@/lib/i18n'
import type { MessageKey } from '@/lib/i18n'
import type { LocaleId } from '@/lib/i18n/locales'

/**
 * The picture on the landing page: the product, drawn with its own parts.
 *
 * Not a screenshot. It uses the real menu, words, icons and colours, so it
 * follows a rename, a new palette, dark mode and the reader's language, and it
 * shows no person and no number that would have to be made up.
 */
const SHORTCUTS: ReadonlyArray<{ href: string; icon: string; labelKey: MessageKey }> = [
  { href: '/portal/messages', icon: 'message', labelKey: 'nav.messages' },
  { href: '/portal/report', icon: 'alert', labelKey: 'nav.report' },
  { href: '/portal/opportunities', icon: 'opportunities', labelKey: 'nav.opportunities' },
  { href: '/portal/agenda', icon: 'event', labelKey: 'nav.agenda' },
  { href: '/portal/unterlagen', icon: 'clipboard', labelKey: 'nav.documents' },
  { href: '/portal/chores', icon: 'calendar', labelKey: 'nav.chores' },
  { href: '/portal/rules', icon: 'scroll', labelKey: 'nav.rules' },
  { href: '/portal/apartment', icon: 'building', labelKey: 'nav.apartment' },
]

function Icon({ name, className }: { name: string; className: string }) {
  const Glyph = NAV_ICONS[name]
  return Glyph ? <Glyph className={className} aria-hidden="true" /> : null
}

export function ProductPreview({ locale }: { locale: LocaleId }) {
  const t = createTranslator(locale)
  const shortcuts = SHORTCUTS.filter((item) => isAvailable(item.href)).slice(0, 6)
  const areas = visibleMegaMenuGroups(WIDEST_CAPABILITIES)
    .flatMap((group) => ('items' in group ? group.items : []))
    .filter((item) => !item.href.endsWith('/new'))
    .slice(0, 6)

  return (
    <div className="relative mx-auto h-[27rem] w-full max-w-[34rem]" aria-hidden="true">
      {/* The team's side, behind. */}
      <div className="absolute end-0 top-0 h-[22rem] w-[78%] overflow-hidden rounded-xl bg-ui-surface shadow-overlay">
        <div className="h-full pt-4 ps-[6.5rem]" lang="de">
          <p className="px-4 pb-2 text-xs font-semibold text-ui-text">{BRAND.shortName}</p>
          {areas.map((area) => (
            <div
              key={area.href}
              className="flex items-center gap-2.5 border-t border-ui-border px-4 py-2.5"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-sm bg-action-soft text-action">
                <Icon name={area.icon} className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-ui-text">
                  {area.label}
                </span>
                <span className="block truncate text-2xs text-ui-muted">{area.desc}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* The client's phone, in front. */}
      <div className="absolute bottom-0 start-0 flex h-[25rem] w-[12.75rem] flex-col overflow-hidden rounded-2xl border-[6px] border-ui-text bg-ui-canvas shadow-overlay">
        <div className="flex items-center justify-between px-3.5 pb-2 pt-3.5">
          <span className="text-xs font-semibold text-ui-text">{t(BRAND.portalTitleKey)}</span>
          <span className="flex items-center gap-1 text-2xs text-ui-muted">
            <Languages className="h-3 w-3" />
            {locale.toUpperCase()}
          </span>
        </div>
        <div className="flex-1 space-y-2 px-2.5">
          <div className="flex items-center gap-2 rounded-lg bg-action px-3 py-3 text-on-action">
            <Icon name="message" className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 text-2xs font-medium leading-snug">
              {t('tour.stepMessages')}
            </span>
            <ChevronRight className="h-3 w-3 shrink-0 rtl:rotate-180" />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {shortcuts.map((item) => (
              <span
                key={item.href}
                className="flex h-[3.4rem] flex-col items-center justify-center gap-1 overflow-hidden rounded-md bg-ui-surface px-1 text-center text-[0.5625rem] font-medium leading-tight text-ui-text"
              >
                <Icon name={item.icon} className="h-4 w-4 shrink-0 text-action" />
                <span className="line-clamp-2 max-w-full hyphens-auto break-words text-center leading-tight">{t(item.labelKey)}</span>
              </span>
            ))}
          </div>
        </div>
        <div className="flex justify-around bg-ui-surface px-1 py-2.5">
          {portalTabItems().map((tab, index) => (
            <Icon
              key={tab.href}
              name={tab.icon}
              className={`h-4 w-4 ${index === 0 ? 'text-action' : 'text-ui-muted'}`}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
