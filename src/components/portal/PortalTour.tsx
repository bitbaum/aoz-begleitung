import Link from 'next/link'
import { X } from 'lucide-react'
import { dismissPortalTour } from '@/lib/actions/community-portal'
import { PORTAL_TOUR_STEPS } from '@/lib/config/portal-tour'
import { NAV_ICONS } from '@/lib/config/navigation'
import type { Translator } from '@/lib/i18n'

/**
 * First-run tour (B14): icons and one short sentence each, in the reader's
 * language. Every step is a link, so the tour doubles as a way in. Closing it
 * is remembered per resident (`PortalTourDismissal`), not per device.
 */
export function PortalTour({ t }: { t: Translator }) {
  return (
    <section className="card mb-6 border-brand-primary" aria-labelledby="portal-tour-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="portal-tour-title" className="font-semibold text-ui-text">
            {t('tour.title')}
          </h2>
          <p className="text-sm text-ui-muted">{t('tour.intro')}</p>
        </div>
        <form action={dismissPortalTour}>
          <button
            type="submit"
            className="btn-ghost min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
            aria-label={t('tour.close')}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2">
        {PORTAL_TOUR_STEPS.map((step) => {
          const Icon = NAV_ICONS[step.icon]
          return (
            <li key={step.id}>
              <Link
                href={step.href}
                className="flex min-h-[44px] items-center gap-3 rounded-md bg-ui-subtle px-3 py-2 text-sm text-ui-text hover:bg-ui-border"
              >
                <Icon className="h-6 w-6 shrink-0 text-brand-primary" aria-hidden="true" />
                {t(step.textKey)}
              </Link>
            </li>
          )
        })}
      </ol>
      <form action={dismissPortalTour} className="mt-3 flex justify-end">
        <button type="submit" className="btn-outline min-h-[44px]">
          {t('tour.done')}
        </button>
      </form>
    </section>
  )
}
