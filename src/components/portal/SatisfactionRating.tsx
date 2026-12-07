'use client'

import { useState } from 'react'
import { SATISFACTION_EMOJIS } from '@/lib/constants/labels/residents'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import type { MessageKey } from '@/lib/i18n'
import { daysBetween } from '@/lib/utils'
import { TextBox } from '@/components/ui/TextBox'

interface SatisfactionRatingProps {
  currentRating?: number | null
  lastCheckInDate?: Date | null
}

/** One per emoji, worst first — the same order as SATISFACTION_EMOJIS. */
const RATING_KEYS: readonly MessageKey[] = [
  'satisfaction.rating1',
  'satisfaction.rating2',
  'satisfaction.rating3',
  'satisfaction.rating4',
  'satisfaction.rating5',
]

export function SatisfactionRating({ currentRating, lastCheckInDate }: SatisfactionRatingProps) {
  const t = useT()
  const locale = useLocale()
  const [rating, setRating] = useState<number | null>(null)
  const [concerns, setConcerns] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submittedWithConcerns, setSubmittedWithConcerns] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showConcernsField, setShowConcernsField] = useState(false)
  const [forceShowForm, setForceShowForm] = useState(false)

  // Determine if we should prompt (no check-in in the last 7 days)
  const daysSinceLastCheckIn = lastCheckInDate ? daysBetween(lastCheckInDate) : null
  const shouldPrompt = daysSinceLastCheckIn === null || daysSinceLastCheckIn >= 7

  const handleRatingSelect = (newRating: number) => {
    setRating(newRating)
    // Show concerns field for low ratings, hide for good ones
    setShowConcernsField(newRating <= 2)
  }

  const submitCheckIn = async (finalRating: number, finalConcerns: string) => {
    if (isSubmitting) return

    setIsSubmitting(true)
    setError(null)

    try {
      const response = await fetch('/api/portal/satisfaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: finalRating,
          concerns: finalConcerns.trim() || undefined,
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to save')
      }

      setSubmittedWithConcerns(!!finalConcerns.trim())
      setSubmitted(true)
      setShowConcernsField(false)
      setConcerns('')
    } catch {
      setError(t('error.saveFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmitWithConcerns = () => {
    if (rating) {
      submitCheckIn(rating, concerns)
    }
  }

  // Show thank you message if just submitted
  if (submitted) {
    return (
      <div className="card bg-status-success/10 border-status-success/25">
        <div className="text-center py-6">
          <span className="text-5xl mb-4 block">✓</span>
          <h2 className="text-xl font-semibold text-status-success-text mb-2">
            {t('satisfaction.thankYouTitle')}
          </h2>
          <p className="text-status-success-text">{t('satisfaction.thankYouMessage')}</p>
          {rating && rating <= 2 && submittedWithConcerns && (
            <p className="text-sm text-status-success mt-3">
              {t('satisfaction.concernsForwarded')}
            </p>
          )}
        </div>
      </div>
    )
  }

  // Show subtle indicator if recently checked in
  if (!shouldPrompt && !rating && !forceShowForm) {
    // "Today" rather than "0 days ago". Intl owns the rest: "vor 3 Tagen",
    // "3 дня назад" — Russian and Ukrainian have three plural forms, which a
    // "day"/"days" pair of strings can never get right.
    const daysDisplay =
      daysSinceLastCheckIn === 0
        ? t('satisfaction.today')
        : new Intl.RelativeTimeFormat(locale.intlTag, { numeric: 'auto' }).format(
            -(daysSinceLastCheckIn ?? 0),
            'day',
          )

    return (
      <div className="card bg-ui-subtle">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-ui-muted">{t('satisfaction.lastFeedback')}</p>
            <div className="flex items-center gap-2 mt-1">
              {currentRating && (
                <span className="text-2xl">{SATISFACTION_EMOJIS[currentRating - 1]}</span>
              )}
              <span className="text-ui-muted">{daysDisplay}</span>
            </div>
          </div>
          <button
            onClick={() => setForceShowForm(true)}
            className="text-sm text-brand-primary hover:underline min-h-[44px] flex items-center"
          >
            {t('satisfaction.newFeedback')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="card border-brand-primary/20 bg-ui-surface">
      <div className="text-center mb-6">
        <h2 className="text-xl font-semibold text-ui-text mb-2">{t('satisfaction.title')}</h2>
        <p className="text-ui-muted">{t('satisfaction.subtitle')}</p>
      </div>

      {error && (
        <div className="mb-4 alert-error text-center" role="alert" aria-live="polite">
          {error}
        </div>
      )}

      {/* Emoji Buttons */}
      <div className="flex justify-center gap-3 sm:gap-4 mb-4">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            onClick={() => handleRatingSelect(value)}
            disabled={isSubmitting}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-lg transition-all text-2xl sm:text-3xl flex items-center justify-center ${
              rating === value
                ? 'bg-brand-primary text-ui-on-accent ring-2 ring-brand-primary ring-offset-2 scale-110'
                : 'bg-ui-surface hover:bg-brand-primary/10 hover:scale-105'
            } ${isSubmitting ? 'opacity-50 cursor-not-allowed' : ''}`}
            title={t(RATING_KEYS[value - 1])}
            aria-label={t(RATING_KEYS[value - 1])}
          >
            {SATISFACTION_EMOJIS[value - 1]}
          </button>
        ))}
      </div>

      {/* Labels under buttons */}
      <div className="flex justify-center gap-3 sm:gap-4 mb-4">
        <span className="text-xs text-ui-muted w-14 sm:w-16 text-center">
          {t('satisfaction.scaleBad')}
        </span>
        <span className="text-xs text-ui-muted w-14 sm:w-16 text-center"></span>
        <span className="text-xs text-ui-muted w-14 sm:w-16 text-center">
          {t('satisfaction.scaleOkay')}
        </span>
        <span className="text-xs text-ui-muted w-14 sm:w-16 text-center"></span>
        <span className="text-xs text-ui-muted w-14 sm:w-16 text-center">
          {t('satisfaction.scaleGreat')}
        </span>
      </div>

      {/* Concerns field for low ratings */}
      {showConcernsField && rating && rating <= 2 && (
        <div className="mt-6 p-4 bg-ui-surface rounded-lg border border-status-warning/30">
          <TextBox
            label={
              <>
                {t('satisfaction.commentPrompt')}{' '}
                <span className="text-ui-muted">{t('satisfaction.optional')}</span>
              </>
            }
            id="satisfaction-concerns"
            value={concerns}
            onValueChange={setConcerns}
            placeholder={t('satisfaction.commentPlaceholder')}
            rows={3}
            disabled={isSubmitting}
            maxLength={2000}
          />
          <div className="flex gap-3 mt-3">
            <button
              onClick={handleSubmitWithConcerns}
              disabled={isSubmitting}
              className="flex-1 btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? t('satisfaction.sending') : t('satisfaction.send')}
            </button>
            <button
              onClick={() => submitCheckIn(rating, '')}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm text-ui-muted hover:text-ui-text min-h-[44px]"
            >
              {t('satisfaction.sendWithoutComment')}
            </button>
          </div>
        </div>
      )}

      {/* Submit button for good ratings (3-5) */}
      {rating && rating >= 3 && (
        <div className="mt-4 text-center">
          <button
            onClick={() => submitCheckIn(rating, '')}
            disabled={isSubmitting}
            className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? t('satisfaction.sending') : t('satisfaction.sendFeedback')}
          </button>
        </div>
      )}

      <p className="text-xs text-ui-muted mt-4 text-center">{t('satisfaction.privacyNote')}</p>
    </div>
  )
}
