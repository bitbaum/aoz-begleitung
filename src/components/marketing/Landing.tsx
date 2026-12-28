import Link from 'next/link'
import { clsx } from 'clsx'
import { ChevronDown, X } from 'lucide-react'
import { SheetLink } from '@/components/ui/Sheet'
import { AI_DISCLOSURE_HREF } from '@/lib/config/ai-disclosure'
import { BRAND, hasModule } from '@/lib/config/brand'
import { NAV_ICONS } from '@/lib/config/navigation'
import { productSurfaces } from '@/lib/config/product-surface'
import { PRIVATE_FRONT_ROUTE } from '@/lib/auth/route-boundaries'
import { loginPath, PUBLIC_DEFAULT_LOCALE } from '@/lib/config/public-locales'
import { getAllPosts } from '@/lib/blog/posts'
import { availableLocales } from '@/lib/i18n'
import { LOCALES } from '@/lib/i18n/locales'
import { formatCalendarDateLong } from '@/lib/utils/formatting'
import {
  marketingCopy,
  type MarketingCopy,
  type PublicLocaleId,
} from '@/lib/constants/labels/marketing'
import type { MarketingPoint } from '@/lib/constants/labels/marketing-types'
import { WorkChooser } from '@/components/work/WorkChooser'
import { hasWorkPages, workPath, workRoles } from '@/lib/simulation/work-pages'
import { ProductPreview } from './ProductPreview'

/**
 * What a stranger sees at the product's own address.
 *
 * One sentence and a picture, then what it does for each side, then what it
 * refuses to know. Everything longer is one click away. `/willkommen` renders
 * it in German and `/[lang]/willkommen` in the others; only the copy differs.
 *
 * Prerendered: reads configuration and the blog folder, never a session or
 * the database (`(public)/layout.tsx` says why that must stay so).
 */
export function Landing({ locale }: { locale: PublicLocaleId }) {
  const c = marketingCopy(locale)
  return (
    // `lang` here, not on <html>: the root layout is shared with the whole
    // product and cannot know this route's language.
    <div
      className="space-y-20 sm:space-y-28"
      lang={LOCALES[locale].intlTag}
      dir={LOCALES[locale].dir}
    >
      <Hero c={c} locale={locale} />
      <Story c={c} />
      <Side title={c.clientsTitle} lead={c.clientsLead} points={c.forClients} />
      <Languages title={c.languagesTitle} />
      {/* The team's own words are German, as its screens are. */}
      {locale === PUBLIC_DEFAULT_LOCALE && hasWorkPages() ? (
        <Work c={c} />
      ) : (
        <Side title={c.teamTitle} lead={c.teamLead} points={c.forTeam} />
      )}
      <NeverRecorded c={c} />
      <Reading c={c} locale={locale} />
    </div>
  )
}

const HEADING = 'text-2xl font-semibold tracking-heading text-ui-text text-balance sm:text-3xl'

function Hero({ c, locale }: { c: MarketingCopy; locale: PublicLocaleId }) {
  return (
    <section className="grid items-center gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-10">
      <div>
        <h1 className="text-4xl font-semibold leading-[1.05] tracking-display text-ui-text text-balance sm:text-5xl lg:text-6xl">
          {c.headline}
        </h1>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-ui-muted">{c.subline}</p>
        {BRAND.features.privateFront ? (
          <div className="mt-8 flex flex-wrap gap-2">
            <Link href={PRIVATE_FRONT_ROUTE} className="btn-primary px-8">
              {c.ctaDemo}
            </Link>
            <Link href={loginPath(locale)} className="btn-ghost">
              {c.ctaPrimary}
            </Link>
          </div>
        ) : (
          <>
            <Link href={loginPath(locale)} className="btn-primary mt-8 px-8">
              {c.ctaPrimary}
            </Link>
            <p className="mt-3 text-sm text-ui-muted">{c.ctaNote}</p>
          </>
        )}
      </div>
      <ProductPreview locale={locale} />
    </section>
  )
}

const SIDE_TONE = {
  client: { card: 'bg-action text-on-action', quiet: 'opacity-80' },
  team: { card: 'bg-ui-surface text-ui-text', quiet: 'text-ui-muted' },
} as const

/** The same matter from both sides, in the order it happens. */
function Story({ c }: { c: MarketingCopy }) {
  const sides = { client: c.clientsTitle, team: c.teamTitle }
  return (
    <section>
      <h2 className={HEADING}>{c.storyTitle}</h2>
      <ol className="mt-8 grid gap-4 md:auto-cols-fr md:grid-flow-col">
        {c.story.map((step) => {
          const tone = SIDE_TONE[step.side]
          return (
            <li key={step.title} className={clsx('rounded-lg p-6', tone.card)}>
              <p className={clsx('text-sm', tone.quiet)}>{sides[step.side]}</p>
              <h3 className="mt-6 text-xl font-semibold text-balance">{step.title}</h3>
              <p className={clsx('mt-1', tone.quiet)}>{step.body}</p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Side({ title, lead, points }: { title: string; lead: string; points: MarketingPoint[] }) {
  const shown = points.filter((point) => !point.module || hasModule(point.module))
  return (
    <section>
      <h2 className={HEADING}>{title}</h2>
      <p className="mt-2 text-lg text-ui-muted">{lead}</p>
      <ul className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((point) => {
          const Icon = NAV_ICONS[point.icon]
          return (
            <li key={point.title} className="flex gap-4">
              <span className="icon-container shrink-0" aria-hidden="true">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold text-ui-text">{point.title}</h3>
                <p className="mt-1 text-[0.9375rem] leading-relaxed text-ui-muted">{point.body}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Every job in the team, step by step, from the walkthrough's own text. */
function Work({ c }: { c: MarketingCopy }) {
  return (
    <section>
      <h2 className={HEADING}>{c.teamTitle}</h2>
      <div className="mt-2">
        <WorkChooser
          roles={workRoles().map(({ key, label, role, guide }) => ({
            key,
            label,
            role,
            work: guide.work ?? '',
            steps: guide.steps,
            href: workPath(key),
          }))}
        />
      </div>
    </section>
  )
}

/** The languages the portal really comes in, each in its own writing. */
function Languages({ title }: { title: string }) {
  return (
    <section className="rounded-lg bg-ui-surface px-6 py-10 text-center sm:py-14">
      <h2 className={HEADING}>{title}</h2>
      <ul className="mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-x-6 gap-y-3 text-lg text-ui-muted">
        {availableLocales().map((language) => (
          <li key={language.id} lang={language.intlTag} dir={language.dir}>
            {language.endonym}
          </li>
        ))}
      </ul>
    </section>
  )
}

function NeverRecorded({ c }: { c: MarketingCopy }) {
  return (
    <section className="grid gap-8 lg:grid-cols-2 lg:gap-16">
      <div>
        <h2 className={HEADING}>{c.ethicsTitle}</h2>
        <p className="mt-2 max-w-md text-lg text-ui-muted">{c.ethicsBody}</p>
      </div>
      <ul className="sheet">
        {c.neverTracked.map((item) => (
          <li key={item} className="sheet-row gap-3 text-ui-text">
            <X className="h-4 w-4 shrink-0 text-ui-muted" aria-hidden="true" />
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Reading({ c, locale }: { c: MarketingCopy; locale: PublicLocaleId }) {
  return (
    <section>
      <h2 className={HEADING}>{c.readTitle}</h2>
      <details className="sheet group mt-6">
        <summary className="sheet-row cursor-pointer list-none justify-between font-medium text-ui-text">
          {c.surfaceTitle}
          <ChevronDown
            className="h-5 w-5 text-ui-muted transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-8 px-5 pb-6 pt-2">
          {c.surfaceStaffNote && <p className="text-sm text-ui-muted">{c.surfaceStaffNote}</p>}
          {productSurfaces(locale).map((surface) => (
            <div key={surface.title}>
              <h3 className="font-semibold text-ui-text">{surface.title}</h3>
              <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {surface.areas.map((area) => (
                  <div key={area.title}>
                    <dt className="text-sm font-medium text-ui-text">{area.title}</dt>
                    <dd className="mt-0.5 text-sm leading-relaxed text-ui-muted">
                      {area.entries.join(', ')}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </details>
      <div className="sheet mt-4">
        <SheetLink href={AI_DISCLOSURE_HREF} title={c.aiLink} />
        {getAllPosts()
          .filter((post) => post.lang === locale)
          .slice(0, 2)
          .map((post) => (
            <SheetLink
              key={post.slug}
              href={`/blog/${post.slug}`}
              title={post.title}
              detail={formatCalendarDateLong(post.date)}
            />
          ))}
        {BRAND.features.productStory && <SheetLink href="/blog" title={c.blogLink} />}
      </div>
    </section>
  )
}
