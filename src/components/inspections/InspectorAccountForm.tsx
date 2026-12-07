'use client'

import { useActionState } from 'react'
import { createInspectorAccount, type InspectionActionState } from '@/lib/actions/inspections'
import { INSPECTION_LABELS as L } from '@/lib/constants/labels/housing-ops'

export function InspectorAccountForm() {
  const [state, formAction, pending] = useActionState<InspectionActionState, FormData>(
    createInspectorAccount,
    {},
  )
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="inspector-name" className="label">
            {L.inspectorName}
          </label>
          <input id="inspector-name" name="name" className="input" required minLength={2} />
        </div>
        <div>
          <label htmlFor="inspector-email" className="label">
            {L.inspectorEmail}
          </label>
          <input id="inspector-email" name="email" type="email" className="input" required />
        </div>
      </div>
      {state.error && (
        <p role="alert" className="alert-error">
          {state.error}
        </p>
      )}
      {state.ok && (
        <div role="status" className="alert-success space-y-2">
          <p>{state.message}</p>
          {state.claimUrl && <p className="break-all font-mono text-sm">{state.claimUrl}</p>}
        </div>
      )}
      <button
        type="submit"
        className="btn-primary min-h-[44px] w-full sm:w-auto"
        disabled={pending}
      >
        {pending ? L.saving : L.inspectorSubmit}
      </button>
    </form>
  )
}
