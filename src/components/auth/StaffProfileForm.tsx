'use client'

import { useActionState } from 'react'
import { saveStaffProfile, type StaffProfileFormState } from '@/lib/actions/staff-profile'
import { STAFF_PROFILE_LABELS as L } from '@/lib/constants/labels/staff-profile'
import { TextBox } from '@/components/ui/TextBox'

const EMPTY: StaffProfileFormState = {}

/** The staff member's own «Mein Team» profile. The form owns its values, so an error keeps them. */
export function StaffProfileForm({
  name,
  bio,
  languages,
  reachability,
}: {
  name: string
  bio: string | null
  languages: readonly string[]
  reachability: string | null
}) {
  const [state, action, pending] = useActionState(saveStaffProfile, EMPTY)
  return (
    <section className="card space-y-3" aria-labelledby="staff-profile-title">
      <h2 id="staff-profile-title" className="text-lg font-semibold text-ui-text">
        {L.title}
      </h2>
      <p className="text-sm text-ui-muted">{L.intro}</p>
      <form action={action} className="space-y-3">
        <label className="block">
          <span className="label">{L.name}</span>
          <input
            name="name"
            defaultValue={name}
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
            className="input min-h-[44px] w-full"
          />
        </label>
        <TextBox
          label={L.bio}
          hint={L.bioHint}
          id="staff-bio"
          name="bio"
          rows={3}
          defaultValue={bio ?? ''}
        />
        <label className="block">
          <span className="label">{L.languages}</span>
          <input
            name="languages"
            defaultValue={languages.join(', ')}
            placeholder={L.languagesHint}
            className="input min-h-[44px] w-full"
          />
        </label>
        <label className="block">
          <span className="label">{L.reachability}</span>
          <input
            name="reachability"
            defaultValue={reachability ?? ''}
            placeholder={L.reachabilityHint}
            className="input min-h-[44px] w-full"
          />
        </label>
        {state.error ? <p className="text-sm text-status-error-text">{state.error}</p> : null}
        {state.ok ? (
          <p className="text-sm text-status-success-text" role="status">
            {L.saved}
          </p>
        ) : null}
        <button className="btn-primary min-h-[44px]" disabled={pending}>
          {L.save}
        </button>
      </form>
    </section>
  )
}
