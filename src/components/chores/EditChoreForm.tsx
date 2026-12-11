'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { TextBox } from '@/components/ui/TextBox'
import { showToast } from '@/components/ui/Toast'
import { FrequencyPicker } from '@/components/chores/FrequencyPicker'
import type { Frequency } from '@/lib/chores/engine'
import { TASK_CATEGORY_ICONS } from '@/lib/config/household-tasks'
import { useLocale, useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import {
  CHORE_CATEGORY_IDS,
  CHORE_PRIORITY_IDS,
  choreCategoryLabel,
  chorePriorityLabel,
} from '@/lib/i18n/chore-labels'
import { frequencyPickerLabels } from '@/lib/i18n/chore-turn-labels'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'

export interface EditableTask {
  id: string
  title: string
  description: string | null
  instructions: string | null
  checklist: string[]
  category: string
  priority: string
  estimatedMinutes: number | null
  frequency: Frequency | null
  excludedResidentIds: string[]
  graceDays: number | null
}

/**
 * Editing a household task — for the people in the flat (portal) and staff
 * alike: the words come from the reader's dictionary (German for staff, who
 * have no locale provider), the endpoint decides who is writing. Every saved
 * change is recorded with its author in the task's history.
 */
export function EditChoreForm({
  task,
  flatmates,
  endpoint,
  doneHref,
  archivedHref,
  today,
  defaultGraceDays,
}: {
  task: EditableTask
  flatmates: (NamedResident & { id: string })[]
  endpoint: string
  doneHref: string
  archivedHref: string
  today: string
  defaultGraceDays: number
}) {
  const t = useT()
  const locale = useLocale()
  const errorText = useResidentError()
  const router = useRouter()
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description ?? '')
  const [instructions, setInstructions] = useState(task.instructions ?? '')
  const [checklist, setChecklist] = useState(task.checklist.join('\n'))
  const [category, setCategory] = useState(task.category)
  const [priority, setPriority] = useState(task.priority)
  const [minutes, setMinutes] = useState(task.estimatedMinutes?.toString() ?? '')
  const [frequency, setFrequency] = useState<Frequency | null>(task.frequency)
  const [taking, setTaking] = useState<string[]>(
    flatmates.map((f) => f.id).filter((id) => !task.excludedResidentIds.includes(id)),
  )
  const [grace, setGrace] = useState(task.graceDays?.toString() ?? '')
  const [saving, setSaving] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: description.trim() || null,
          instructions: instructions.trim() || null,
          checklist,
          category,
          priority,
          estimatedMinutes: minutes ? Number(minutes) : null,
          frequency,
          participantIds: taking,
          graceDays: grace === '' ? null : Number(grace),
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        showToast('error', errorText(body.error))
        return
      }
      showToast('success', t('chores.editSaved'))
      router.push(doneHref)
      router.refresh()
    } catch {
      showToast('error', t('error.generic'))
    } finally {
      setSaving(false)
    }
  }

  async function archive() {
    const res = await fetch(endpoint, { method: 'DELETE' })
    if (!res.ok) {
      showToast('error', t('error.generic'))
      return
    }
    showToast('success', t('chores.archived'))
    router.push(archivedHref)
    router.refresh()
  }

  const inputClass = 'w-full rounded-lg border border-ui-border-strong p-3 text-sm min-h-[44px]'

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="card space-y-4">
        <label className="block">
          <span className="block text-sm font-medium text-ui-muted mb-1">
            {t('chores.formTitle')} *
          </span>
          <input
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
          />
        </label>

        <FrequencyPicker
          labels={frequencyPickerLabels(t, locale.intlTag)}
          value={frequency}
          onChange={setFrequency}
          today={today}
        />

        {flatmates.length > 0 && (
          <fieldset>
            <legend className="text-sm font-medium text-ui-muted mb-1">
              {t('chores.participants')}
            </legend>
            <div className="flex flex-wrap gap-2">
              {flatmates.map((person) => {
                const on = taking.includes(person.id)
                return (
                  <button
                    key={person.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setTaking((now) =>
                        on ? now.filter((id) => id !== person.id) : [...now, person.id],
                      )
                    }
                    className={`min-h-[44px] px-3 rounded-lg text-sm font-medium border-2 ${
                      on
                        ? 'bg-brand-primary/10 text-brand-primary border-brand-primary'
                        : 'bg-ui-subtle text-ui-muted border-transparent line-through'
                    }`}
                  >
                    {residentName(person)}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-ui-muted mt-1">{t('chores.participantsHint')}</p>
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="block text-sm font-medium text-ui-muted mb-1">
              {t('chores.formMinutes')}
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={480}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className={inputClass}
            />
          </label>
          {frequency && (
            <label className="block">
              <span className="block text-sm font-medium text-ui-muted mb-1">
                {t('chores.graceDays')}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={14}
                value={grace}
                placeholder={String(defaultGraceDays)}
                onChange={(e) => setGrace(e.target.value)}
                className={inputClass}
              />
              <span className="block text-xs text-ui-muted mt-1">{t('chores.graceHint')}</span>
            </label>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="block text-sm font-medium text-ui-muted mb-1">
              {t('chores.formCategory')}
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              {CHORE_CATEGORY_IDS.map((key) => (
                <option key={key} value={key}>
                  {TASK_CATEGORY_ICONS[key]} {choreCategoryLabel(t, key)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-ui-muted mb-1">
              {t('chores.formPriority')}
            </span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className={inputClass}
            >
              {CHORE_PRIORITY_IDS.map((key) => (
                <option key={key} value={key}>
                  {chorePriorityLabel(t, key)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <TextBox
          label={t('chores.formInstructions')}
          id="edit-instructions"
          rows={2}
          value={instructions}
          onValueChange={setInstructions}
          placeholder={t('chores.formInstructionsPlaceholder')}
        />

        <div>
          <p className="text-sm font-medium text-ui-muted mb-1">{t('chores.checklist')}</p>
          <p className="text-xs text-ui-muted mb-1">{t('chores.formChecklistHint')}</p>
          <TextBox id="edit-checklist" rows={4} value={checklist} onValueChange={setChecklist} />
        </div>

        <TextBox
          label={t('chores.formDescription')}
          id="edit-description"
          rows={2}
          value={description}
          onValueChange={setDescription}
          placeholder={t('chores.formDescriptionPlaceholder')}
        />

        <button type="submit" disabled={saving} className="btn-primary w-full min-h-[44px]">
          {saving ? t('action.saving') : t('chores.editSave')}
        </button>
      </form>

      <div className="card">
        <ConfirmDialog
          title={t('chores.archive')}
          message={t('chores.archiveConfirm')}
          confirmLabel={t('chores.archive')}
          cancelLabel={t('action.cancel')}
          processingLabel={t('action.saving')}
          variant="danger"
          onConfirm={archive}
        >
          <button type="button" className="btn-secondary min-h-[44px]">
            {t('chores.archive')}
          </button>
        </ConfirmDialog>
      </div>
    </div>
  )
}
