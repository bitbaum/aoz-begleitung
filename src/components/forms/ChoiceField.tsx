'use client'

/**
 * Choose a person or a home. A short list is an ordinary list; a long one gets
 * a search field above it, and the list holds what was found. Either way the
 * choice is a real <select>, so the keyboard, «required» and the phone's own
 * picker keep working. @see lib/choices/types.ts
 */
import { useEffect, useId, useRef, useState } from 'react'
import { CHOICE_LABELS as L } from '@/lib/constants/labels/ui'
import type { Choice, Choices } from '@/lib/choices/types'

/** Long enough that a typed word is one question, short enough to feel immediate. */
const TYPING_PAUSE_MS = 250

interface Props {
  choices: Choices
  name: string
  id?: string
  required?: boolean
  defaultValue?: string
  /** The empty option. With `required` it cannot be chosen again. */
  placeholder: string
  /** Not offered here, e.g. people already on the list. */
  without?: readonly string[]
  onChoose?: (id: string) => void
}

export function ChoiceField({
  choices,
  name,
  id,
  required,
  defaultValue = '',
  placeholder,
  without = [],
  onChoose,
}: Props) {
  const fallbackId = useId()
  const fieldId = id ?? fallbackId
  const [value, setValue] = useState(defaultValue)
  const [found, setFound] = useState<Choice[]>(choices.options)
  const [state, setState] = useState<'idle' | 'none' | 'failed'>('idle')
  const latest = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const choose = (next: string) => {
    setValue(next)
    onChoose?.(next)
  }

  const search = (q: string) => {
    clearTimeout(timer.current)
    const mine = ++latest.current
    if (!q.trim()) return
    timer.current = setTimeout(async () => {
      try {
        const answer = await fetch(`/api/choices?${new URLSearchParams({ set: choices.set, q })}`)
        if (!answer.ok) throw new Error(String(answer.status))
        const all: Choice[] = await answer.json()
        const options = all.filter((option) => !without.includes(option.id))
        if (mine !== latest.current) return // an older question answered late
        setFound(options)
        setState(options.length === 0 ? 'none' : 'idle')
        // One hit is the answer; otherwise nothing is chosen until they choose.
        choose(options.length === 1 ? options[0].id : '')
      } catch {
        if (mine === latest.current) setState('failed')
      }
    }, TYPING_PAUSE_MS)
  }

  const offered = found.filter((option) => !without.includes(option.id))
  return (
    <>
      {choices.searched && (
        <input
          type="search"
          className="input mb-2"
          aria-label={L.search}
          aria-controls={fieldId}
          placeholder={choices.set.startsWith('people:') ? L.searchPerson : L.searchHome}
          onChange={(event) => search(event.target.value)}
          // Enter searches; it must not send the form around it.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
        />
      )}
      <select
        id={fieldId}
        name={name}
        required={required}
        className="input"
        value={value}
        onChange={(event) => choose(event.target.value)}
      >
        <option value="" disabled={required}>
          {choices.searched && offered.length > 1 && !value ? L.found(offered.length) : placeholder}
        </option>
        {offered.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {choices.searched && (
        <p role="status" className="mt-1 text-xs text-ui-muted">
          {state === 'none' ? L.none : state === 'failed' ? L.failed : null}
        </p>
      )}
    </>
  )
}
