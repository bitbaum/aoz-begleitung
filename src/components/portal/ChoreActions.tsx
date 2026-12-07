'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'
import { TextBox } from '@/components/ui/TextBox'

interface Roommate extends NamedResident {
  id: string
}

interface ChoreActionsProps {
  taskId: string
  roommates: Roommate[]
  /** The task's agreed definition of done. Empty = this house hasn't set one. */
  checklist?: string[]
  /** Minutes this task is expected to take — what counts if nothing is logged. */
  estimatedMinutes?: number | null
}

type ActiveModal = 'complete' | 'request' | 'attention' | 'complaint' | null

export function ChoreActions({
  taskId,
  roommates,
  checklist = [],
  estimatedMinutes,
}: ChoreActionsProps) {
  const router = useRouter()
  const t = useT()
  const errorText = useResidentError()
  const [activeModal, setActiveModal] = useState<ActiveModal>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const modalPanelRef = useRef<HTMLDivElement>(null)
  const previouslyFocusedRef = useRef<HTMLElement | null>(null)

  const closeModal = () => setActiveModal(null)

  useEffect(() => {
    if (!activeModal) return
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null
    modalPanelRef.current?.focus()

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeModal()
      }
    }
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previouslyFocusedRef.current?.focus?.()
    }
  }, [activeModal])

  async function submitChoreAction(
    endpoint: string,
    buildBody: (form: FormData) => Record<string, unknown>,
    successMessage: string,
    e: React.FormEvent<HTMLFormElement>,
  ) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const form = new FormData(e.currentTarget)
    try {
      const res = await fetch(`/api/portal/chores/${taskId}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBody(form)),
      })
      if (res.ok) {
        setSuccess(successMessage)
        setActiveModal(null)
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

  const handleComplete = (e: React.FormEvent<HTMLFormElement>) =>
    submitChoreAction(
      'complete',
      (form) => ({
        notes: form.get('notes') || undefined,
        durationMinutes: form.get('durationMinutes')
          ? Number(form.get('durationMinutes'))
          : undefined,
        // Partial ticks are deliberately allowed. Someone who did four of five
        // things has done four things; forcing all-or-nothing would push them to
        // either overclaim or log nothing at all, and both corrupt the record.
        completedItems: form.getAll('completedItems').map(String),
      }),
      t('chores.okCompleted'),
      e,
    )

  const handleRequest = (e: React.FormEvent<HTMLFormElement>) =>
    submitChoreAction(
      'request',
      (form) => ({
        requestedResidentId: form.get('requestedResidentId') || undefined,
        message: form.get('message') || undefined,
      }),
      t('chores.okRequested'),
      e,
    )

  const handleAttention = (e: React.FormEvent<HTMLFormElement>) =>
    submitChoreAction(
      'attention',
      (form) => ({
        message: form.get('message') || undefined,
      }),
      t('chores.okFlagged'),
      e,
    )

  const handleComplaint = (e: React.FormEvent<HTMLFormElement>) =>
    submitChoreAction(
      'complaint',
      (form) => ({
        description: form.get('description'),
      }),
      t('chores.okComplained'),
      e,
    )

  return (
    <div>
      {/* Success / Error messages */}
      {success && (
        <div className="mb-4 alert-success" role="status" aria-live="polite">
          {success}
        </div>
      )}
      {error && (
        <div className="mb-4 alert-error" role="alert" aria-live="polite">
          {error}
        </div>
      )}

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => {
            setActiveModal('complete')
            setSuccess(null)
            setError(null)
          }}
          className="min-h-[44px] px-4 py-3 bg-status-success/10 text-status-success-text hover:bg-status-success/15 rounded-lg text-sm font-medium transition-colors"
        >
          ✓ {t('chores.markDone')}
        </button>
        <button
          onClick={() => {
            setActiveModal('request')
            setSuccess(null)
            setError(null)
          }}
          className="min-h-[44px] px-4 py-3 bg-brand-secondary/10 text-brand-secondary hover:bg-brand-secondary/15 rounded-lg text-sm font-medium transition-colors"
        >
          📩 {t('chores.ask')}
        </button>
        <button
          onClick={() => {
            setActiveModal('attention')
            setSuccess(null)
            setError(null)
          }}
          className="min-h-[44px] px-4 py-3 bg-status-warning/10 text-status-warning-text hover:bg-status-warning/15 rounded-lg text-sm font-medium transition-colors"
        >
          ⚠️ {t('chores.flag')}
        </button>
        <button
          onClick={() => {
            setActiveModal('complaint')
            setSuccess(null)
            setError(null)
          }}
          className="min-h-[44px] px-4 py-3 bg-status-error/8 text-status-error-text hover:bg-status-error/12 rounded-lg text-sm font-medium transition-colors"
        >
          🚨 {t('chores.reportProblem')}
        </button>
      </div>

      {/* Modal forms */}
      {activeModal && (
        <div className="scrim z-50 flex items-end justify-center p-4 sm:items-center">
          <div
            ref={modalPanelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="chore-modal-title"
            tabIndex={-1}
            className="bg-ui-surface rounded-t-xl sm:rounded-lg w-full max-w-md max-h-[80vh] overflow-y-auto p-6 focus:outline-none"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 id="chore-modal-title" className="font-semibold text-ui-text">
                {activeModal === 'complete' && t('chores.completeTitle')}
                {activeModal === 'request' && t('chores.askTitle')}
                {activeModal === 'attention' && t('chores.flagTitle')}
                {activeModal === 'complaint' && t('chores.problemTitle')}
              </h3>
              <button onClick={closeModal} className="btn-icon" aria-label={t('action.close')}>
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeModal === 'complete' && (
              <form onSubmit={handleComplete} className="space-y-4">
                {checklist.length > 0 && (
                  <fieldset>
                    <legend className="block text-sm font-medium text-ui-muted mb-1">
                      {t('chores.completeChecklistTitle')}
                    </legend>
                    <p className="text-xs text-ui-muted mb-2">
                      {t('chores.completeChecklistHint')}
                    </p>
                    <div className="space-y-1">
                      {checklist.map((item) => (
                        <label
                          key={item}
                          className="flex items-center gap-3 min-h-[44px] px-2 -mx-2 rounded-lg cursor-pointer hover:bg-ui-subtle"
                        >
                          <input
                            type="checkbox"
                            name="completedItems"
                            value={item}
                            defaultChecked
                            className="w-5 h-5 shrink-0 accent-brand-primary"
                          />
                          <span className="text-sm text-ui-text">{item}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <div>
                  <TextBox
                    label={t('chores.completeNotes')}
                    name="notes"
                    rows={3}
                    placeholder={t('chores.completeChecklistTitle')}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ui-muted mb-1">
                    {t('chores.completeDuration')}
                  </label>
                  <input
                    name="durationMinutes"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="480"
                    placeholder={estimatedMinutes ? String(estimatedMinutes) : undefined}
                    className="w-full rounded-lg border border-ui-border-strong p-3 text-sm"
                  />
                  <p className="text-xs text-ui-muted mt-1">{t('chores.completeDurationHint')}</p>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full min-h-[44px]"
                >
                  {submitting ? t('action.saving') : t('chores.markDone')}
                </button>
              </form>
            )}

            {activeModal === 'request' && (
              <form onSubmit={handleRequest} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-ui-muted mb-1">
                    {t('chores.askWho')}
                  </label>
                  <select
                    name="requestedResidentId"
                    className="w-full rounded-lg border border-ui-border-strong p-3 text-sm min-h-[44px]"
                  >
                    <option value="">{t('chores.askEveryone')}</option>
                    {roommates.map((r) => (
                      <option key={r.id} value={r.id}>
                        {residentName(r)}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-ui-muted mt-1">{t('chores.askEveryoneHint')}</p>
                </div>
                <div>
                  <TextBox
                    label={t('chores.messageOptional')}
                    name="message"
                    rows={2}
                    placeholder={t('chores.askPlaceholder')}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full min-h-[44px]"
                >
                  {submitting ? t('chores.sending') : t('chores.askSubmit')}
                </button>
              </form>
            )}

            {activeModal === 'attention' && (
              <form onSubmit={handleAttention} className="space-y-4">
                <div>
                  <TextBox
                    label={t('chores.messageOptional')}
                    name="message"
                    rows={3}
                    placeholder={t('chores.flagPlaceholder')}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full min-h-[44px]"
                >
                  {submitting ? t('chores.flagging') : t('chores.flagSubmit')}
                </button>
              </form>
            )}

            {activeModal === 'complaint' && (
              <form onSubmit={handleComplaint} className="space-y-4">
                <p className="text-sm text-ui-muted">{t('chores.problemNote')}</p>
                <div>
                  <TextBox
                    label={t('chores.problemDescription')}
                    name="description"
                    required
                    rows={4}
                    placeholder={t('chores.problemPlaceholder')}
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full min-h-[44px]"
                >
                  {submitting ? t('chores.reporting') : t('chores.reportProblem')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
