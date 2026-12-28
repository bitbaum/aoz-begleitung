import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { GUIDE_WORDS, GuideSteps } from '@bitbaum/sitekit/guide/react'
import '@bitbaum/sitekit/guide.css'
import { SheetLink } from '@/components/ui/Sheet'
import { StepPicture } from '@/components/work/StepPicture'
import { workPath, workRoles } from '@/lib/simulation/work-pages'

/**
 * One role's work, step by step, and what the product does in each step: the
 * walkthrough's own text as a page. Prerendered; it reads no session.
 */
export const dynamic = 'force-static'
export const dynamicParams = false

type Params = { params: Promise<{ rolle: string }> }

export const generateStaticParams = () => workRoles().map(({ key }) => ({ rolle: key }))

const find = async ({ params }: Params) => {
  const { rolle } = await params
  return workRoles().find(({ key }) => key === rolle)
}

export async function generateMetadata(props: Params): Promise<Metadata> {
  const chosen = await find(props)
  if (!chosen) return {}
  return {
    title: `Ihre Arbeit ${chosen.role}`,
    description: chosen.guide.work,
    alternates: { canonical: workPath(chosen.key) },
  }
}

export default async function WorkPage(props: Params) {
  const chosen = await find(props)
  if (!chosen) notFound()
  const { key, role, guide } = chosen
  const demo = `/demo?rolle=${key}`
  return (
    <div lang="de-CH" className="space-y-16 sm:space-y-24">
      <header className="max-w-3xl">
        <p className="text-lg font-medium text-action">Ihre Arbeit {role}</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-display text-ui-text text-balance sm:text-5xl">
          {guide.work}
        </h1>
        <ol className="mt-8 grid gap-2 sm:grid-cols-2">
          {guide.steps.map((step, index) => (
            <li key={step.task} className="flex items-baseline gap-3 text-lg text-ui-text">
              <span className="font-semibold text-action" aria-hidden="true">
                {index + 1}
              </span>
              {step.task}
            </li>
          ))}
        </ol>
        <p className="mt-8 text-lg text-ui-muted">
          Das Portal hilft Ihnen bei jedem dieser Schritte. Sie sehen, was als Nächstes dran ist,
          warum, und wann es erledigt ist.
        </p>
        <Link href={demo} className="btn-primary mt-6 px-8">
          Selbst ausprobieren
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </header>

      <section aria-label="Schritt für Schritt" className="guide-page">
        <GuideSteps
          guide={guide}
          words={GUIDE_WORDS.de}
          picture={(step, index) => <StepPicture role={key} step={step} index={index} />}
        />
        <p className="mt-10 text-sm text-ui-muted">
          Die Bilder zeigen das echte Portal mit erfundenen Personen.
        </p>
      </section>

      <section>
        <h2 className="text-2xl font-semibold tracking-heading text-ui-text">Andere Aufgaben</h2>
        <div className="sheet mt-6">
          {workRoles()
            .filter((other) => other.key !== key)
            .map((other) => (
              <SheetLink
                key={other.key}
                href={workPath(other.key)}
                title={other.label}
                detail={other.guide.work}
              />
            ))}
        </div>
      </section>
    </div>
  )
}
