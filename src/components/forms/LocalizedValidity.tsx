'use client'

/**
 * Required-field and format messages in the READER's language.
 *
 * A browser writes its own bubble — "Wähle ein Element in der Liste aus" — in
 * the language of the browser, not of the page. In the portal that put a
 * German sentence in front of a Turkish reader on every unfilled select
 * (2026-12-08). Fine for staff, who work in German; not for clients.
 *
 * Mounted ONCE, inside the portal's LocaleProvider, it covers every native
 * field in every portal form without a change per page or per field: on the
 * `invalid` event it sets the message for the failing constraint from the
 * dictionary; on the next edit it clears only a message it set itself, so a
 * form that sets its own custom validity keeps it. The browser still does
 * the checking, the focusing and the bubble — only the words are ours.
 */

import { useEffect } from 'react'
import { useT } from '@/lib/i18n/LocaleProvider'
import type { MessageKey } from '@/lib/i18n'

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

function isField(target: EventTarget | null): target is Field {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement
  )
}

/** The dictionary sentence for a field's failing constraint, or null if none fails. */
export function validityMessage(field: Field, t: (key: MessageKey) => string): string | null {
  const v = field.validity
  const fill = (key: MessageKey, value: string | number) => t(key).replace('«0»', String(value))
  const type = field instanceof HTMLInputElement ? field.type : ''
  if (v.valueMissing) {
    if (field instanceof HTMLSelectElement || type === 'radio') return t('validation.choose')
    if (type === 'checkbox') return t('validation.check')
    return t('validation.required')
  }
  if (v.typeMismatch) return type === 'email' ? t('validation.email') : t('validation.format')
  if (v.tooShort && 'minLength' in field) return fill('validation.tooShort', field.minLength)
  if (v.tooLong && 'maxLength' in field) return fill('validation.tooLong', field.maxLength)
  if (v.rangeUnderflow && field instanceof HTMLInputElement)
    return fill('validation.min', field.min)
  if (v.rangeOverflow && field instanceof HTMLInputElement) return fill('validation.max', field.max)
  if (v.patternMismatch || v.badInput || v.stepMismatch) return t('validation.format')
  return null
}

export function LocalizedValidity() {
  const t = useT()
  useEffect(() => {
    // The fields whose custom message is ours to clear.
    const ours = new WeakSet<Field>()

    const onInvalid = (event: Event) => {
      const field = event.target
      if (!isField(field)) return
      // Someone else's custom message (a form's own check) wins.
      if (field.validity.customError && !ours.has(field)) return
      if (ours.has(field)) field.setCustomValidity('')
      const message = validityMessage(field, t)
      if (!message) return
      field.setCustomValidity(message)
      ours.add(field)
    }
    const onEdit = (event: Event) => {
      const field = event.target
      if (!isField(field) || !ours.has(field)) return
      field.setCustomValidity('')
      ours.delete(field)
    }

    // `invalid` does not bubble: listen in the capture phase.
    document.addEventListener('invalid', onInvalid, true)
    document.addEventListener('input', onEdit, true)
    document.addEventListener('change', onEdit, true)
    return () => {
      document.removeEventListener('invalid', onInvalid, true)
      document.removeEventListener('input', onEdit, true)
      document.removeEventListener('change', onEdit, true)
    }
  }, [t])
  return null
}
