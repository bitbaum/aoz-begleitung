'use client'

/**
 * The fields of a question list in the survey question schema — the one form
 * engine. Rendered by the anonymous survey (portal) and the inspection
 * checklist (inspectors), with copy handed in already resolved, so this file
 * holds no text of its own and no language.
 *
 * One column, every choice a full-width row of at least 44px, logical spacing
 * only — it is read on a phone, often in Arabic, or standing in a stairwell.
 */

import { TextBox } from '@/components/ui/TextBox'

export interface RenderedQuestion {
  id: string
  name: string
  type: 'single' | 'multi' | 'scale' | 'text'
  prompt: string
  choices: { id: string; label: string }[]
  otherLabel: string | null
}

export interface QuestionFieldLabels {
  textHint: string
  otherPlaceholder: string
}

const CHOICE_ROW =
  'flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-ui-border px-3 py-2 text-ui-text hover:border-ui-border-strong has-[:checked]:border-ui-text has-[:checked]:bg-ui-subtle'

export function QuestionFields({
  questions,
  labels,
  initial,
}: {
  questions: RenderedQuestion[]
  labels: QuestionFieldLabels
  /** Pre-selected answers (read back after a refused submit, or a done visit). */
  initial?: Record<string, string | string[]>
}) {
  return (
    <ol className="space-y-6">
      {questions.map((question, index) => {
        const preset = initial?.[question.id]
        const isChecked = (id: string) =>
          Array.isArray(preset) ? preset.includes(id) : preset === id
        return (
          <li key={question.id}>
            <fieldset className="card space-y-3">
              <legend className="sr-only">{question.prompt}</legend>
              <p className="font-medium text-ui-text" aria-hidden>
                <span className="numeric text-ui-muted me-2">{index + 1}.</span>
                {question.prompt}
              </p>

              {question.type === 'text' ? (
                <TextBox
                  name={question.name}
                  ariaLabel={question.prompt}
                  maxLength={2000}
                  hint={labels.textHint}
                  defaultValue={typeof preset === 'string' ? preset : undefined}
                />
              ) : (
                <div className="space-y-2">
                  {question.choices.map((choice) => (
                    <label key={choice.id} className={CHOICE_ROW}>
                      <input
                        type={question.type === 'multi' ? 'checkbox' : 'radio'}
                        name={question.name}
                        value={choice.id}
                        defaultChecked={isChecked(choice.id)}
                        className="h-5 w-5 shrink-0"
                      />
                      <span>{choice.label}</span>
                    </label>
                  ))}
                  {question.otherLabel && (
                    <label className="block pt-1">
                      <span className="label">{question.otherLabel}</span>
                      <input
                        type="text"
                        name={`${question.name}:other`}
                        className="input"
                        maxLength={2000}
                        placeholder={labels.otherPlaceholder}
                        autoComplete="off"
                      />
                    </label>
                  )}
                </div>
              )}
            </fieldset>
          </li>
        )
      })}
    </ol>
  )
}
