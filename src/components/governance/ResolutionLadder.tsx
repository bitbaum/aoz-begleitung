'use client'

import { Glyph } from '@/components/ui/Glyph'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { ResolutionStage } from '@/lib/db'
import { advanceResolutionStage } from '@/lib/actions/governance'
import {
  RESOLUTION_LADDER,
  RESOLUTION_OWNER_LABELS,
  RESOLUTION_STAGE_BY_KEY,
  RESOLUTION_STAGE_COLORS,
} from '@/lib/config/conflict-resolution'
import { TextBox } from '@/components/ui/TextBox'

interface ResolutionLadderProps {
  incidentId: string
  currentStage: ResolutionStage
  /** For whoever may see where it stands but not move it on. */
  readOnly?: boolean
  recommendation: {
    recommendedStage: ResolutionStage
    shouldEscalate: boolean
    isOverdue: boolean
    daysOverdue: number
    reason: string
  }
}

/**
 * Where this conflict stands, what should happen next, and why.
 *
 * The rungs are shown as a path rather than a status dropdown so it is visible
 * that escalation is a sequence with earlier, lighter steps — and that the
 * current position says nothing about who was at fault.
 */
export function ResolutionLadder({
  incidentId,
  currentStage,
  readOnly = false,
  recommendation,
}: ResolutionLadderProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [note, setNote] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState<string | null>(null)

  const currentRung = RESOLUTION_STAGE_BY_KEY[currentStage].rung

  function moveTo(stage: ResolutionStage) {
    setError(null)
    startTransition(async () => {
      const result = await advanceResolutionStage({
        incidentId,
        stage,
        note: note || undefined,
        answer: stage === 'CLOSED' ? answer : undefined,
      })
      if (result.success) {
        setNote('')
        setAnswer('')
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <section className="card" aria-labelledby="ladder-heading">
      <h2 id="ladder-heading" className="mb-1 text-lg font-semibold text-ui-text">
        Konfliktbearbeitung
      </h2>
      <p className="mb-4 text-sm text-ui-muted">
        Jeder Schritt endet mit einer konkreten Abmachung und einem Datum, an dem überprüft wird, ob
        sie gehalten hat. Ein Schritt weiter heisst: die bisherige Lösung hat nicht getragen —
        nicht, dass jemand schuld ist.
      </p>

      <ol className="space-y-1">
        {RESOLUTION_LADDER.filter((def) => def.stage !== 'CLOSED').map((def) => {
          const isCurrent = def.stage === currentStage
          const isDone = def.rung < currentRung

          return (
            <li
              key={def.stage}
              data-guide={isCurrent ? 'ladder-now' : undefined}
              className={`rounded-md px-3 py-2 ${isCurrent ? 'bg-action-soft' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-ui-text">
                  {isDone && <Glyph name="check" className="me-1.5 inline h-4 w-4" />}
                  {def.label}
                  {isCurrent && (
                    <span className={`ml-2 badge ${RESOLUTION_STAGE_COLORS[def.stage]}`}>
                      Aktuell
                    </span>
                  )}
                </p>
                <span className="text-xs text-ui-muted">
                  {RESOLUTION_OWNER_LABELS[def.owner]} · {def.targetDays} Tage
                </span>
              </div>
              {isCurrent && (
                <p className="mt-1 text-sm leading-6 text-ui-muted">{def.description}</p>
              )}
            </li>
          )
        })}
      </ol>

      <div
        className={`mt-4 rounded-md p-3 text-sm ${
          recommendation.shouldEscalate
            ? 'bg-status-warning/10 text-status-warning-text'
            : recommendation.isOverdue
              ? 'bg-status-info/10 text-status-info-text'
              : 'bg-ui-subtle text-ui-text'
        }`}
      >
        <p className="font-medium">Empfehlung</p>
        <p className="mt-1 leading-6">{recommendation.reason}</p>
      </div>

      {!readOnly && currentStage !== 'CLOSED' && (
        <div className="mt-4 border-t border-ui-border pt-4">
          <TextBox
            label="Notiz zum Schrittwechsel"
            id={`ladder-note-${incidentId}`}
            value={note}
            onValueChange={setNote}
            rows={2}
            placeholder="Was ist passiert? Wird im Verlauf festgehalten."
          />

          {error && (
            <p className="mt-2 text-sm text-status-error-text" role="alert">
              {error}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {recommendation.shouldEscalate && (
              <button
                type="button"
                onClick={() => moveTo(recommendation.recommendedStage)}
                disabled={isPending}
                className="btn-primary min-h-[44px]"
              >
                {`Weiter zu «${RESOLUTION_STAGE_BY_KEY[recommendation.recommendedStage].label}»`}
              </button>
            )}
          </div>

          {/* The recommendation is advice: somebody who asked for a mediation
              must not wait for a deadline to pass first. */}
          <details className="mt-3">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-action">
              Anderen Schritt wählen
            </summary>
            <div className="flex flex-wrap gap-2 pt-1">
              {RESOLUTION_LADDER.filter(
                (def) => def.stage !== 'CLOSED' && def.stage !== currentStage,
              ).map((def) => (
                <button
                  key={def.stage}
                  type="button"
                  onClick={() => moveTo(def.stage)}
                  disabled={isPending}
                  className="btn-outline min-h-[44px]"
                >
                  {def.label}
                </button>
              ))}
            </div>
          </details>

          <details className="mt-1">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-action">
              Konflikt abschliessen
            </summary>
            <div className="space-y-3 pt-1">
              <TextBox
                label="Antwort an die meldende Person"
                id={`ladder-answer-${incidentId}`}
                value={answer}
                onValueChange={setAnswer}
                rows={3}
                placeholder="Wie ist es ausgegangen? Die Person liest diesen Text im Portal."
              />
              <button
                type="button"
                onClick={() => moveTo('CLOSED')}
                disabled={isPending || answer.trim().length < 2}
                className="btn-primary min-h-[44px]"
              >
                Abschliessen und antworten
              </button>
            </div>
          </details>
        </div>
      )}
    </section>
  )
}
