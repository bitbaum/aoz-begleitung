'use client'

import { useState } from 'react'
import Link from '@/components/ui/Link'
import { ArrowRight } from 'lucide-react'
import type { GuideStep } from '@bitbaum/sitekit/guide'
import { StepPicture } from './StepPicture'

export interface WorkRole {
  key: string
  label: string
  role: string
  work: string
  steps: readonly GuideStep[]
  href: string
}

/**
 * «Ihre Arbeit als …»: choose who you are, see your own job in steps, and for
 * each step what usually gets lost and what the product does about it.
 */
export function WorkChooser({ roles }: { roles: readonly WorkRole[] }) {
  const [key, setKey] = useState(roles[0].key)
  const [at, setAt] = useState(0)
  const chosen = roles.find((role) => role.key === key) ?? roles[0]
  const step = chosen.steps[at]

  return (
    <div>
      <fieldset>
        <legend className="text-lg text-ui-muted">Was machen Sie?</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {roles.map((role) => (
            <button
              key={role.key}
              type="button"
              aria-pressed={role.key === key}
              onClick={() => {
                setKey(role.key)
                setAt(0)
              }}
              className={`min-h-[44px] rounded-full px-4 font-medium transition-colors ${
                role.key === key
                  ? 'bg-action text-on-action'
                  : 'bg-ui-surface text-ui-text hover:bg-action-soft'
              }`}
            >
              {role.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-14">
        <div>
          <h3 className="text-xl font-semibold text-ui-text text-balance">
            Ihre Arbeit {chosen.role}
          </h3>
          <p className="mt-1 text-lg text-ui-muted">{chosen.work}</p>
          <ol className="mt-5 space-y-1">
            {chosen.steps.map((row, index) => (
              <li key={row.task}>
                <button
                  type="button"
                  aria-expanded={index === at}
                  onClick={() => setAt(index)}
                  className={`flex w-full gap-4 rounded-lg px-4 py-3 text-start transition-colors ${
                    index === at ? 'bg-ui-surface' : 'hover:bg-ui-surface/60'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                      index === at ? 'bg-action text-on-action' : 'bg-action-soft text-action'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block font-medium text-ui-text">{row.task}</span>
                    {index === at && (
                      <span className="mt-2 block space-y-2 text-[0.9375rem] leading-relaxed">
                        <span className="block text-ui-muted">
                          Was leicht verloren geht: {row.lost}
                        </span>
                        <span className="block text-ui-text">
                          <span className="font-medium text-action">Im Portal:</span> {row.text}
                        </span>
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <Link href={chosen.href} className="btn-outline mt-5">
            Der ganze Ablauf {chosen.role}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="self-center">
          <StepPicture key={`${key}-${at}`} role={key} step={step} index={at} />
        </div>
      </div>
      <p className="mt-6 text-sm text-ui-muted">
        Die Bilder zeigen das echte Portal mit erfundenen Personen.
      </p>
    </div>
  )
}
