import Link from 'next/link'

/**
 * Two portal cards from housing operations, copy handed in translated:
 *  - an announced visit: who comes, when, why — read live from the booking,
 *    so it can never show a time the booking no longer has;
 *  - the newcomer's part of the move-in checklist, with where to do it.
 */

export interface VisitNotice {
  id: string
  when: string
  who: string
  why: string
}

export function PortalVisitNoticeCard({
  visits,
  labels,
}: {
  visits: VisitNotice[]
  labels: { title: string; intro: string; when: string; who: string; why: string; access: string }
}) {
  if (visits.length === 0) return null
  return (
    <section className="card space-y-3" aria-labelledby="visit-notice-title">
      <h2 id="visit-notice-title" className="text-lg font-semibold text-ui-text">
        {labels.title}
      </h2>
      <p className="text-ui-muted">{labels.intro}</p>
      <ul className="space-y-3">
        {visits.map((visit) => (
          <li key={visit.id} className="rounded-lg border border-ui-border p-3">
            <dl className="space-y-1">
              <div>
                <dt className="inline font-medium text-ui-text">{labels.when}</dt>{' '}
                <dd className="numeric inline text-ui-text">{visit.when}</dd>
              </div>
              <div>
                <dt className="inline font-medium text-ui-text">{labels.who}</dt>{' '}
                <dd className="inline text-ui-text">{visit.who}</dd>
              </div>
              <div>
                <dt className="inline font-medium text-ui-text">{labels.why}</dt>{' '}
                <dd className="inline text-ui-text">{visit.why}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ui-muted">{labels.access}</p>
    </section>
  )
}

export interface MoveInStep {
  id: string
  label: string
  done: boolean
  href?: string
}

export function PortalMoveInCard({
  steps,
  labels,
}: {
  steps: MoveInStep[]
  labels: { title: string; intro: string; done: string; open: string; go: string }
}) {
  if (steps.length === 0 || steps.every((step) => step.done)) return null
  return (
    <section className="card space-y-3" aria-labelledby="move-in-title">
      <h2 id="move-in-title" className="text-lg font-semibold text-ui-text">
        {labels.title}
      </h2>
      <p className="text-ui-muted">{labels.intro}</p>
      <ul className="divide-y divide-ui-border">
        {steps.map((step) => (
          <li key={step.id} className="flex min-h-[44px] items-center justify-between gap-3 py-2">
            <span className={step.done ? 'text-ui-muted line-through' : 'text-ui-text'}>
              {step.label}
            </span>
            {step.done ? (
              <span className="badge badge-active">{labels.done}</span>
            ) : step.href ? (
              <Link href={step.href} className="btn-outline min-h-[44px] px-3 text-sm">
                {labels.go}
              </Link>
            ) : (
              <span className="badge badge-pending">{labels.open}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
