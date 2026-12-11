'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  TASK_CATEGORY_ICONS,
  TASK_TEMPLATES,
  type TaskTemplate,
} from '@/lib/config/household-tasks'
import { useLocale, useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import {
  CHORE_CATEGORY_IDS,
  CHORE_PRIORITY_IDS,
  CHORE_TYPE_IDS,
  choreCategoryLabel,
  choreChecklistPlaceholder,
  chorePriorityLabel,
  choreTypeDescription,
  choreTypeLabel,
  translatedTemplate,
} from '@/lib/i18n/chore-labels'
import { TextBox } from '@/components/ui/TextBox'
import { todayIn } from '@bitbaum/whenkit'
import { FrequencyPicker } from '@/components/chores/FrequencyPicker'
import type { Frequency } from '@/lib/chores/engine'
import { frequencyPickerLabels } from '@/lib/i18n/chore-turn-labels'
import { FLAT_ZONE } from '@/lib/chores/adapt'

export function CreateChoreForm() {
  const router = useRouter()
  const t = useT()
  const locale = useLocale()
  const errorText = useResidentError()
  const templates = TASK_TEMPLATES.map((template) => translatedTemplate(t, template))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Pre-fill from template
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('CLEANING')
  const [taskType, setTaskType] = useState('RECURRING_AS_NEEDED')
  const [instructions, setInstructions] = useState('')
  const [checklist, setChecklist] = useState('')
  const [frequency, setFrequency] = useState<Frequency | null>(null)
  const [estimatedMinutes, setEstimatedMinutes] = useState('')

  function applyTemplate(template: TaskTemplate) {
    setTitle(template.title)
    setCategory(template.category)
    setTaskType(template.frequency ? 'RECURRING_SCHEDULED' : template.taskType)
    setInstructions(template.instructions || '')
    setChecklist((template.checklist || []).join('\n'))
    setFrequency(template.frequency ?? null)
    setEstimatedMinutes(template.estimatedMinutes?.toString() || '')
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    const formData = new FormData(e.currentTarget)

    try {
      const res = await fetch('/api/portal/chores', {
        method: 'POST',
        body: formData,
      })
      if (res.ok) {
        const data = await res.json()
        const taskId = data?.data?.id
        router.push(
          taskId ? `/portal/chores/${taskId}?created=true` : '/portal/chores?created=true',
        )
        router.refresh()
      } else {
        const data = await res.json()
        setError(errorText(data.error))
      }
    } catch {
      setError(t('error.generic'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div>
      {/* Template picker */}
      <div className="mb-6">
        <h3 className="font-medium text-ui-text mb-3">{t('chores.useTemplate')}</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => applyTemplate(template)}
              className="min-h-[44px] p-3 bg-ui-subtle hover:bg-ui-subtle rounded-lg text-start transition-colors"
            >
              <span className="text-lg">{TASK_CATEGORY_ICONS[template.category]}</span>
              <p className="text-sm font-medium text-ui-text mt-1">{template.title}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Form */}
      {error && (
        <div className="mb-4 alert-error" role="alert" aria-live="polite">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Title */}
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-ui-muted mb-1">
            {t('chores.formTitle')} *
          </label>
          <input
            id="title"
            name="title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('chores.formTitlePlaceholder')}
            className="w-full rounded-lg border border-ui-border-strong p-3 text-sm"
          />
        </div>

        {/* Category */}
        <div>
          <label htmlFor="category" className="block text-sm font-medium text-ui-muted mb-1">
            {t('chores.formCategory')}
          </label>
          <select
            id="category"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg border border-ui-border-strong p-3 text-sm min-h-[44px]"
          >
            {CHORE_CATEGORY_IDS.map((key) => ({ key, label: choreCategoryLabel(t, key) })).map(
              ({ key, label }) => (
                <option key={key} value={key}>
                  {TASK_CATEGORY_ICONS[key]} {label}
                </option>
              ),
            )}
          </select>
        </div>

        {/* Task type */}
        <div>
          <label className="block text-sm font-medium text-ui-muted mb-2">
            {t('chores.formType')}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {CHORE_TYPE_IDS.map((key) => ({ key, label: choreTypeLabel(t, key) })).map(
              ({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTaskType(key)}
                  className={`min-h-[44px] p-3 rounded-lg text-start text-sm transition-colors ${
                    taskType === key
                      ? 'bg-brand-primary/10 text-brand-primary border-2 border-brand-primary'
                      : 'bg-ui-subtle text-ui-muted border-2 border-transparent hover:bg-ui-subtle'
                  }`}
                >
                  <p className="font-medium">{label}</p>
                  <p className="text-xs mt-0.5 opacity-75">{choreTypeDescription(t, key)}</p>
                </button>
              ),
            )}
          </div>
          <input type="hidden" name="taskType" value={taskType} />
        </div>

        {/* How often — a standing task gets fair automatic turns. */}
        {taskType === 'RECURRING_SCHEDULED' && (
          <FrequencyPicker
            labels={frequencyPickerLabels(t, locale.intlTag)}
            value={frequency}
            onChange={setFrequency}
            name="frequency"
            today={todayIn(FLAT_ZONE)}
          />
        )}

        {/* Priority */}
        <div>
          <label htmlFor="priority" className="block text-sm font-medium text-ui-muted mb-1">
            {t('chores.formPriority')}
          </label>
          <select
            id="priority"
            name="priority"
            defaultValue="NORMAL"
            className="w-full rounded-lg border border-ui-border-strong p-3 text-sm min-h-[44px]"
          >
            {CHORE_PRIORITY_IDS.map((key) => ({ key, label: chorePriorityLabel(t, key) })).map(
              ({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ),
            )}
          </select>
        </div>

        {/* Estimated minutes */}
        <div>
          <label
            htmlFor="estimatedMinutes"
            className="block text-sm font-medium text-ui-muted mb-1"
          >
            {t('chores.formMinutes')}
          </label>
          <input
            id="estimatedMinutes"
            name="estimatedMinutes"
            type="number"
            inputMode="numeric"
            min="1"
            max="480"
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
            className="w-full rounded-lg border border-ui-border-strong p-3 text-sm"
          />
        </div>

        {/* Description */}
        <div>
          <TextBox
            label={t('chores.formDescription')}
            id="description"
            name="description"
            rows={2}
            placeholder={t('chores.formDescriptionPlaceholder')}
          />
        </div>

        {/* Instructions */}
        <div>
          <TextBox
            label={t('chores.formInstructions')}
            id="instructions"
            name="instructions"
            rows={2}
            value={instructions}
            onValueChange={setInstructions}
            placeholder={t('chores.formInstructionsPlaceholder')}
          />
        </div>

        {/* Definition of done — one observable action per line */}
        <div>
          <label htmlFor="checklist" className="block text-sm font-medium text-ui-muted mb-1">
            {t('chores.checklist')}
          </label>
          <p className="text-xs text-ui-muted mb-1">{t('chores.formChecklistHint')}</p>
          <TextBox
            id="checklist"
            name="checklist"
            rows={4}
            value={checklist}
            onValueChange={setChecklist}
            placeholder={choreChecklistPlaceholder(t)}
          />
        </div>

        <button type="submit" disabled={submitting} className="btn-primary w-full min-h-[44px]">
          {submitting ? t('chores.creating') : t('chores.formSubmit')}
        </button>
      </form>
    </div>
  )
}
