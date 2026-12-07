'use client'

import { useActionState } from 'react'
import { TextBox } from '@/components/ui/TextBox'
import { suggestActivity, type SuggestState } from '@/lib/actions/community-portal'

/**
 * "I found something free" — a client's suggestion lands as a draft that
 * staff approve (B13). Every word comes in translated through `labels`.
 */
interface Props {
  categories: { value: string; label: string }[]
  costs: { value: string; label: string }[]
  labels: {
    title: string
    description: string
    category: string
    cost: string
    town: string
    schedule: string
    website: string
    submit: string
    sent: string
    invalid: string
    failed: string
  }
}

const EMPTY: SuggestState = {}

export function ActivitySuggestForm({ categories, costs, labels }: Props) {
  const [state, action, pending] = useActionState(suggestActivity, EMPTY)

  if (state.ok) {
    return <p className="mt-3 text-sm text-status-success-text">{labels.sent}</p>
  }

  return (
    <form action={action} className="mt-3 space-y-3">
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{labels.title}</span>
        <input name="title" required maxLength={160} className="input min-h-[44px] w-full" />
      </label>
      <TextBox label={labels.description} name="description" required maxLength={1000} rows={3} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{labels.category}</span>
          <select name="category" defaultValue="COMMUNITY" className="input min-h-[44px] w-full">
            {categories.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{labels.cost}</span>
          <select name="cost" defaultValue="FREE" className="input min-h-[44px] w-full">
            {costs.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{labels.town}</span>
          <input name="town" maxLength={80} className="input min-h-[44px] w-full" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{labels.schedule}</span>
          <input name="schedule" maxLength={300} className="input min-h-[44px] w-full" />
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{labels.website}</span>
        <input
          name="website"
          type="url"
          inputMode="url"
          maxLength={300}
          className="input min-h-[44px] w-full"
        />
      </label>
      {state.error ? (
        <p className="text-sm text-status-error-text">
          {state.error === 'INVALID' ? labels.invalid : labels.failed}
        </p>
      ) : null}
      <button type="submit" className="btn-primary min-h-[44px]" disabled={pending}>
        {labels.submit}
      </button>
    </form>
  )
}
