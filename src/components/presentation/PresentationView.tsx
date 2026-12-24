import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { ProductPreview } from '@/components/marketing/ProductPreview'
import { Logo } from '@/components/ui/Logo'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { ASSIGNABLE_STAFF_ROLES } from '@/lib/auth/role-policy'
import { BRANDS } from '@/lib/config/brand'
import { PROCESSORS } from '@/lib/config/legal'
import { MODULES } from '@/lib/config/modules'
import { PILOT_TARGETS } from '@/lib/config/pilot-targets'
import type {
  Presentation,
  PresentationSection,
  PresentationShow,
} from '@/lib/config/presentations'
import { deskFor } from '@/lib/config/roles'
import { ROLE_LABELS } from '@/lib/constants'
import { availableLocales } from '@/lib/i18n'
import { CountOpening } from './CountOpening'
import { QuestionForm } from './QuestionForm'

function Points({ points }: { points: readonly { title: string; text: string }[] }) {
  return (
    <ul
      className={`grid gap-4 sm:grid-cols-2 ${points.length % 3 === 0 || points.length === 5 ? 'lg:grid-cols-3' : ''}`}
    >
      {points.map((point) => (
        <li key={point.title} className="card break-inside-avoid">
          <h3 className="text-lg font-semibold text-ui-text">{point.title}</h3>
          <p className="mt-1.5 text-ui-muted">{point.text}</p>
        </li>
      ))}
    </ul>
  )
}

/** Parts read from the product, so a presentation cannot say something else. */
const SHOWN: Record<PresentationShow, () => React.ReactNode> = {
  product: () => <ProductPreview locale="de" />,
  desks: () => (
    <Points
      points={ASSIGNABLE_STAFF_ROLES.map((role) => ({
        title: ROLE_LABELS[role],
        text: deskFor(role).description,
      }))}
    />
  ),
  modules: () => (
    <Points
      points={MODULES.map(({ label, description }) => ({ title: label, text: description }))}
    />
  ),
  languages: () => (
    <ul className="flex flex-wrap gap-3">
      {availableLocales().map((locale) => (
        <li
          key={locale.id}
          lang={locale.id}
          dir={locale.dir}
          className="rounded-lg bg-ui-surface px-5 py-3 text-xl font-medium text-ui-text sm:text-2xl"
        >
          {locale.endonym}
        </li>
      ))}
    </ul>
  ),
  targets: () => (
    <dl className="grid gap-4 sm:grid-cols-3">
      {Object.values(PILOT_TARGETS).map((target) => (
        <div key={target.label} className="card flex flex-col-reverse justify-end">
          <dt className="mt-1 text-ui-muted">Ziel: {target.label}</dt>
          <dd className="text-4xl font-semibold tabular-nums text-action sm:text-5xl">
            −{target.reductionPct} %
          </dd>
        </div>
      ))}
    </dl>
  ),
  processors: () => (
    <Points
      points={PROCESSORS.map((processor) => ({
        title: `${processor.name}, ${processor.country}`,
        text: processor.role,
      }))}
    />
  ),
  operators: () => (
    <ul className="grid gap-4 sm:grid-cols-3">
      {Object.values(BRANDS).map((brand) => (
        <li key={brand.id} className="card overflow-hidden p-0">
          {/* Another operator's own colours: the one place that shows a palette
              that is not the active one. */}
          <div className="h-24" style={{ backgroundColor: brand.colors.action }} />
          <div className="p-5">
            <h3 className="text-lg font-semibold text-ui-text">{brand.productName}</h3>
            <p className="mt-1 text-sm text-ui-muted">
              {brand.orgName} · {brand.clientTermPlural}
            </p>
          </div>
        </li>
      ))}
    </ul>
  ),
}

function Section({ section }: { section: PresentationSection }) {
  return (
    <section
      id={section.id}
      className="slides mx-auto flex w-full max-w-5xl flex-col justify-center gap-8 px-5 py-14 sm:px-8 lg:min-h-screen lg:py-20 print:min-h-0 print:break-before-page"
    >
      <div className="max-w-3xl">
        <h2 className="text-balance text-3xl font-semibold leading-tight text-ui-text sm:text-4xl">
          {section.title}
        </h2>
        {section.text && (
          <p className="mt-4 text-lg leading-relaxed text-ui-muted sm:text-xl">{section.text}</p>
        )}
      </div>
      {section.points && <Points points={section.points} />}
      {section.show && SHOWN[section.show]()}
    </section>
  )
}

export function PresentationView({
  presentation,
  recipient,
  linkId,
  backHref,
}: {
  presentation: Presentation
  /** Who the link was made for. */
  recipient?: string
  /** Set when opened through a personal link: then it counts and can be answered. */
  linkId?: string
  /** Set for the team's own look at it. */
  backHref?: string
}) {
  return (
    <article lang="de">
      {linkId && <CountOpening linkId={linkId} />}
      <header className="slides mx-auto flex min-h-[70svh] w-full max-w-5xl flex-col px-5 pb-14 pt-5 sm:px-8 lg:min-h-screen">
        <div className="flex items-center justify-between gap-4 print:hidden">
          {backHref ? (
            <Link href={backHref} className="btn-ghost -ms-3">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Präsentationen
            </Link>
          ) : (
            <span />
          )}
          <ThemeToggle />
        </div>
        <div className="flex flex-1 flex-col justify-center">
          <Logo size="lg" />
          {recipient && <p className="mt-10 text-ui-muted">Für {recipient}</p>}
          <h1
            className={`${recipient ? 'mt-2' : 'mt-10'} max-w-4xl text-balance text-4xl font-semibold leading-[1.1] text-ui-text sm:text-6xl`}
          >
            {presentation.title}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ui-muted sm:text-xl">
            {presentation.lead}
          </p>
        </div>
      </header>
      {presentation.sections.map((section) => (
        <Section key={section.id} section={section} />
      ))}
      {linkId && (
        <section className="mx-auto w-full max-w-5xl px-5 pb-24 pt-14 sm:px-8 print:hidden">
          <div className="max-w-xl space-y-6">
            <h2 className="text-3xl font-semibold text-ui-text sm:text-4xl">
              Was möchten Sie wissen?
            </h2>
            <QuestionForm linkId={linkId} />
          </div>
        </section>
      )}
    </article>
  )
}
