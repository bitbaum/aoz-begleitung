'use client'

import { Suspense } from 'react'
import { usePathname } from 'next/navigation'
import { openGuide } from '@bitbaum/sitekit/guide/react'
import { Play, X } from 'lucide-react'
import { PRESENTER_ROLES } from '@/lib/simulation/presenter'
import type { PersonaSide } from '@/lib/simulation/personas'
import { BRAND } from '@/lib/config/brand'
import { IMPERSONATION_LABELS } from '@/lib/auth/impersonation'
import { DemoGuide } from './DemoGuide'

/**
 * The strip above every /demo session: one tap between the two sides.
 *
 * NOT part of the product, and it looks like it: inverted, above the shell,
 * absent for every real account (both layouts render it for a simulated
 * session only). It always says the data is invented, so a screenshot of a
 * demo screen can never pass for a real person's file.
 *
 * Plain forms: switching is a full navigation on purpose, because every
 * server component on the page was rendered for somebody else. German in
 * every language of the portal — it speaks to the presenter, not the client.
 */
export function PresenterBar({
  side,
  role,
  visiting,
}: {
  side: PersonaSide
  role?: string
  /** The person came with an account of their own and returns to it. */
  visiting: boolean
}) {
  const leaveLabel = visiting ? IMPERSONATION_LABELS.exit : 'Demo beenden'
  const pathname = usePathname()
  const viewing = side === 'resident' ? 'klient' : (role ?? 'admin')
  const sides = [
    { id: 'staff', label: 'Team' },
    { id: 'resident', label: BRAND.clientTerm },
  ] as const

  return (
    <>
      <div
        data-testid="demo-banner"
        data-presenter
        lang="de"
        dir="ltr"
        className="sticky top-0 z-[45] flex h-[var(--presenter-height)] items-center gap-1.5 bg-ui-text px-2 text-sm text-ui-inverse sm:gap-3 sm:px-5"
      >
        <p className="flex min-w-0 items-center gap-2 text-xs sm:text-sm" role="status">
          <span className="hidden font-semibold sm:inline">Demo</span>
          <span className="hidden truncate opacity-75 lg:inline">Alle Personen sind erfunden</span>
          <span className="sr-only lg:hidden">Alle Personen sind erfunden</span>
        </p>
        <button
          type="button"
          onClick={() => openGuide(viewing)}
          aria-label="Rundgang starten"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full text-xs font-semibold hover:bg-ui-inverse/15 sm:min-h-[36px] sm:px-3 sm:text-sm"
        >
          <Play className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden="true" />
          <span className="underline decoration-dotted underline-offset-4 sm:hidden">Demo</span>
          <span className="hidden sm:inline">Rundgang</span>
        </button>

        <form
          action="/api/demo/sign-in"
          method="POST"
          role="group"
          aria-label="Ansicht"
          className="ms-auto flex rounded-full bg-ui-inverse/15 p-0.5"
        >
          <input type="hidden" name="from" value={pathname} />
          {sides.map(({ id, label }) => {
            const current = id === side
            return (
              <button
                key={id}
                type={current ? 'button' : 'submit'}
                name="side"
                value={id}
                aria-pressed={current}
                className={`min-h-[44px] rounded-full px-2.5 font-medium transition-colors sm:min-h-[36px] sm:px-4 ${
                  current ? 'bg-ui-inverse text-ui-text' : 'hover:bg-ui-inverse/15'
                }`}
              >
                {label}
              </button>
            )
          })}
        </form>

        {side === 'staff' && (
          <form action="/api/demo/sign-in" method="POST" className="min-w-0">
            <input type="hidden" name="from" value={pathname} />
            <select
              name="persona"
              aria-label="Rolle"
              value={role ?? ''}
              onChange={(event) => event.currentTarget.form?.requestSubmit()}
              className="min-h-[44px] w-full truncate rounded-full border-0 bg-ui-inverse/15 px-2 text-xs font-medium text-ui-inverse sm:min-h-[36px] sm:px-3 sm:text-sm"
            >
              {PRESENTER_ROLES.map(({ key, label }) => (
                <option key={key} value={key} className="bg-ui-elevated text-ui-text">
                  {label}
                </option>
              ))}
            </select>
          </form>
        )}

        <form action="/api/demo/sign-out" method="POST" className="flex">
          <button
            type="submit"
            aria-label={leaveLabel}
            className="inline-flex min-h-[44px] min-w-[36px] items-center justify-center gap-1.5 rounded-full font-medium hover:bg-ui-inverse/15 lg:px-3"
          >
            <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">{leaveLabel}</span>
          </button>
        </form>
      </div>
      <Suspense>
        <DemoGuide key={viewing} role={viewing} />
      </Suspense>
    </>
  )
}
