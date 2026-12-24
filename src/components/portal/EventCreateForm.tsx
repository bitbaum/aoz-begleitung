'use client'

import { DateInput } from '@/components/ui/DateInput'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { showToast } from '@/components/ui/Toast'
import { createEventAsResident } from '@/lib/actions/events'
import { useLocale, useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import { HOUSE_EVENT_CATEGORY_LABEL_KEYS, HOUSE_EVENT_CATEGORIES } from '@/lib/config/events'
import { TextBox } from '@/components/ui/TextBox'

/**
 * "Neue Veranstaltung", collapsed until asked for.
 *
 * It used to sit permanently open at the top of the page, so the first thing a
 * resident saw was a blank form and the second was whether anything was
 * happening. The reason to open this page is the second one.
 */
export function EventCreateForm() {
  const t = useT()
  const locale = useLocale()
  const errorText = useResidentError()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Not a form action: React empties those afterwards, and a refused entry
  // must stay in the fields.
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const result = await createEventAsResident(data)
      if (!result.success) {
        setError(errorText(result.error))
        return
      }
      setOpen(false)
      showToast('success', t('action.saved'))
      router.refresh()
    } catch {
      setError(t('error.generic'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full min-h-[44px] items-center justify-between gap-2 text-start"
      >
        <span className="text-lg font-semibold text-ui-text">{t('events.createNew')}</span>
        <ChevronDown
          className={`w-5 h-5 shrink-0 text-ui-muted transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="ev-title" className="label">
              {t('events.formTitle')}
            </label>
            <input id="ev-title" name="title" required maxLength={120} className="input" />
          </div>
          <div className="sm:col-span-2">
            <TextBox
              label={t('events.formDescription')}
              id="ev-description"
              name="description"
              required
              rows={3}
              maxLength={2000}
            />
          </div>
          <div>
            <label htmlFor="ev-category" className="label">
              {t('events.formCategory')}
            </label>
            <select id="ev-category" name="category" className="input" defaultValue="SOCIAL">
              {HOUSE_EVENT_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {t(HOUSE_EVENT_CATEGORY_LABEL_KEYS[value])}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ev-location" className="label">
              {t('events.formLocation')}
            </label>
            <input id="ev-location" name="location" maxLength={120} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ev-startsAt" className="label">
              {t('events.formStartsAt')}
            </label>
            <DateInput
              locale={locale.intlTag}
              id="ev-startsAt"
              name="startsAt"
              type="datetime-local"
              required
              className="input"
            />
          </div>
          {error ? (
            <p role="alert" className="alert-error text-sm sm:col-span-2">
              {error}
            </p>
          ) : null}
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="btn-primary min-h-[44px] px-6">
              {t('events.submit')}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-ghost min-h-[44px] px-4"
            >
              {t('action.cancel')}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
