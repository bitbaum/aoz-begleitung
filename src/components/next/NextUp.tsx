'use client'

import { STAFF_INTL } from '@/lib/config/staff-language'
import Link from '@/components/ui/Link'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { takeStepBack } from '@/lib/actions/next-steps'
import type { Step } from '@/lib/next/steps'
import { PreparedWork } from '@/components/prepared/PreparedWork'
import type { Prepared } from '@/lib/prepared/types'
import { LaterMenu } from './LaterMenu'

/** How many steps are named after the first; the rest is listed by topic. */
const SHOWN = 4

/** The one thing to do now, already done as far as possible, and what it leads to. */
export function NextStep({ step, prepared }: { step: Step; prepared?: Prepared | null }) {
  const urgent = step.tier === 0
  return (
    <section
      data-testid="next-step"
      data-guide="next"
      aria-labelledby="next-step"
      className={`rounded-lg p-5 sm:p-6 ${urgent ? 'bg-status-error/10' : 'bg-action-soft'}`}
    >
      <div data-guide="next-why">
        <p className={`text-sm font-medium ${urgent ? 'text-status-error-text' : 'text-action'}`}>
          Als Nächstes
        </p>
        <h2
          id="next-step"
          className="mt-1 text-xl font-semibold leading-snug text-ui-text text-balance sm:text-2xl"
        >
          {step.what}
        </h2>
        <p className="mt-1 text-ui-text">{step.why}</p>
      </div>
      {prepared && (
        <div className="mt-4">
          <PreparedWork prepared={prepared} />
        </div>
      )}
      <div className="mt-4 flex items-center gap-2">
        <Link href={step.href} className={prepared ? 'btn-outline' : 'btn-primary'}>
          {prepared ? 'Alles dazu ansehen' : 'Jetzt erledigen'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        {!urgent && <LaterMenu key={step.id} stepId={step.id} />}
      </div>
      <p className="mt-4 text-sm text-ui-muted">
        Erledigt, wenn {step.done}. {step.then}
      </p>
    </section>
  )
}

/** What follows, in order, each with its reason; and what was put aside. */
export function StepsAfter({
  steps,
  later,
}: {
  steps: readonly Step[]
  later: readonly (Step & { until: Date })[]
}) {
  if (steps.length === 0 && later.length === 0) return null
  return (
    <section data-guide="after" aria-labelledby="steps-after" className="space-y-3">
      {steps.length > 0 && (
        <>
          <h2 id="steps-after" className="text-lg font-semibold text-ui-text">
            Danach
          </h2>
          <ol className="sheet">
            {steps.slice(0, SHOWN).map((step, index) => (
              <li key={step.id}>
                <Link href={step.href} className="sheet-row">
                  <span className="w-5 shrink-0 text-center text-ui-muted" aria-hidden="true">
                    {index + 2}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{step.what}</span>
                    <span className="block text-sm text-ui-muted">{step.why}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ui-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
      {later.length > 0 && (
        <details className="sheet">
          <summary
            id={steps.length > 0 ? undefined : 'steps-after'}
            className="sheet-row cursor-pointer text-ui-muted"
          >
            Zurückgestellt ({later.length})
          </summary>
          {later.map((step) => (
            <form key={step.id} action={takeStepBack} className="sheet-row">
              <input type="hidden" name="stepId" value={step.id} />
              <span className="min-w-0 flex-1">
                <span className="block">{step.what}</span>
                <span className="block text-sm text-ui-muted">
                  Kommt wieder am{' '}
                  {step.until.toLocaleDateString(STAFF_INTL, {
                    timeZone: 'Europe/Zurich',
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </span>
              </span>
              <button type="submit" className="btn-ghost px-3">
                Doch heute
              </button>
            </form>
          ))}
        </details>
      )}
    </section>
  )
}
