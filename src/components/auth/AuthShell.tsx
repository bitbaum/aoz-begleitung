/**
 * Shared chrome for the account pages (login, register, forgot/reset
 * password): logo header, theme toggle, the card, and the success state.
 * SSOT — the four pages differ only in their form.
 *
 * Two things this shell exists to prevent, both of which it used to cause:
 *
 * 1. A DEAD END. The logo was inert and there was no link off the page, so
 *    anyone who arrived at /login — including everyone bounced here by an
 *    expired session — could not reach the product's own homepage again
 *    without editing the URL bar. The logo is now the way back.
 * 2. A PAGE THAT EXPLAINS NOTHING. A lone form asks a stranger to identify
 *    themselves before saying what this is. On a wide screen the landing
 *    page's sentence and picture stand beside it; on a phone the form is
 *    alone, because there it would only push the button away.
 */

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { ProductPreview } from '@/components/marketing/ProductPreview'
import { LegalLinks } from '@/components/marketing/LegalLinks'
import { LOGIN_COPY, PUBLIC_CHROME, marketingCopy } from '@/lib/constants/labels'
import { BRAND } from '@/lib/config/brand'
import {
  PUBLIC_DEFAULT_LOCALE,
  landingPath,
  type PublicLocaleId,
} from '@/lib/config/public-locales'

interface AuthShellProps {
  title: string
  subtitle?: string
  children: React.ReactNode
  /** Rendered below the card (secondary actions, demo doors). */
  footer?: React.ReactNode
  /**
   * The language of the page around the form. German unless the route says
   * otherwise (`/en/login`, `/fr/login`): the pitch beside the form, the way
   * back and the legal links all follow it.
   */
  locale?: PublicLocaleId
  /**
   * The "one login, both roles" line under the title. Right on the sign-in
   * page; noise on a claim link, which is already one person's own account —
   * an inspector or a volunteer is neither role it names.
   */
  showAudienceHint?: boolean
  /** This page IS the front page, so it offers no way back to it. */
  isHome?: boolean
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  locale = PUBLIC_DEFAULT_LOCALE,
  showAudienceHint = true,
  isHome = false,
}: AuthShellProps) {
  const pitch = marketingCopy(locale)
  // German goes to `/`, which already shows a stranger the German landing; the
  // other languages go to their own landing rather than back to German.
  const home = locale === PUBLIC_DEFAULT_LOCALE ? '/' : landingPath(locale)
  return (
    <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,26rem)] lg:items-center gap-8 lg:gap-16">
      <div className="fixed right-4 top-4 z-10">
        <ThemeToggle labels={PUBLIC_CHROME[locale].theme} />
      </div>

      <section className="order-2 lg:order-1 min-w-0 text-center lg:text-start">
        {!isHome && (
          <Link
            href={home}
            className="inline-flex items-center gap-2 min-h-[44px] text-sm text-ui-muted hover:text-ui-text transition-colors"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
            {PUBLIC_CHROME[locale].backToHome}
          </Link>
        )}

        <h2 className="mt-4 hidden text-3xl font-semibold tracking-heading text-ui-text text-balance lg:block">
          {pitch.headline}
        </h2>
        <div className="mt-8 hidden lg:block">
          <ProductPreview locale={locale} />
        </div>
      </section>

      <div className="order-1 lg:order-2 w-full max-w-md mx-auto lg:mx-0">
        <div className="text-center mb-6">
          {/* Named for the product, not "Zurück zur Startseite": the back link
              above already carries that name, and two links with the same
              accessible name pointing at the same place is a screen-reader
              stutter with nothing to choose between them. */}
          <Link
            href={home}
            aria-label={BRAND.productName}
            className="inline-flex flex-col items-center gap-2 transition-opacity hover:opacity-70"
          >
            <Logo size="xl" />
            <span className="text-ui-muted">{PUBLIC_CHROME[locale].tagline}</span>
          </Link>
        </div>

        <div className="card p-6 sm:p-8">
          <h1 className="text-lg font-semibold text-ui-text mb-1 text-center">{title}</h1>
          {subtitle ? <p className="text-sm text-ui-muted mb-1 text-center">{subtitle}</p> : null}
          {showAudienceHint ? (
            <p className="text-xs text-ui-muted mb-6 text-center">
              {LOGIN_COPY[locale].audienceHint}
            </p>
          ) : (
            <div className="mb-6" />
          )}
          {children}
        </div>

        {footer}

        <LegalLinks locale={locale} className="mt-6" />
      </div>
    </div>
  )
}

interface AuthSuccessProps {
  message: string
  detail?: string
}

/** Green checkmark confirmation, shared by login/register/reset outcomes. */
export function AuthSuccess({ message, detail }: AuthSuccessProps) {
  return (
    <div className="text-center py-4" role="status" aria-live="polite">
      <div className="w-12 h-12 mx-auto mb-3 rounded-md bg-status-success/15 ring-1 ring-status-success/25 flex items-center justify-center">
        <svg
          className="w-6 h-6 text-status-success-text"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <p className="text-status-success-text font-medium">{message}</p>
      {detail ? <p className="text-sm text-ui-muted mt-2">{detail}</p> : null}
    </div>
  )
}
