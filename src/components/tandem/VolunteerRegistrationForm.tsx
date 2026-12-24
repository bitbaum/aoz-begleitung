'use client'

import { useActionState } from 'react'
import { registerTandemVolunteer, type TandemFormState } from '@/lib/actions/tandem'
import type { MitmachenCopy } from '@/lib/tandem/public-copy'

type Option = { value: string; label: string }
const EMPTY: TandemFormState = {}

function Choices({ name, legend, options }: { name: string; legend: string; options: Option[] }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ui-text">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map((option) => (
          <label key={option.value} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={name}
              value={option.value}
              className="h-4 w-4 accent-action"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Public, rate-limited on the server. A hidden honeypot field catches simple bots. */
export function VolunteerRegistrationForm({
  copy,
  locale,
  languages,
  offers,
  slots,
}: {
  copy: MitmachenCopy
  /** The receipt by mail comes in the language they registered in. */
  locale: string
  languages: Option[]
  offers: Option[]
  slots: Option[]
}) {
  const [state, action, pending] = useActionState(registerTandemVolunteer, EMPTY)
  if (state.ok) {
    return (
      <p className="card text-status-success-text" role="status">
        {copy.thanks}
      </p>
    )
  }
  const field = 'input min-h-[44px] w-full'
  return (
    <form action={action} className="card space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{copy.firstName}</span>
          <input
            name="firstName"
            required
            maxLength={80}
            autoComplete="given-name"
            className={field}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{copy.lastName}</span>
          <input
            name="lastName"
            required
            maxLength={80}
            autoComplete="family-name"
            className={field}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{copy.email}</span>
          <input
            name="email"
            type="email"
            required
            maxLength={160}
            autoComplete="email"
            className={field}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{copy.phone}</span>
          <input name="phone" type="tel" maxLength={40} autoComplete="tel" className={field} />
        </label>
      </div>
      <Choices name="languages" legend={copy.languages} options={languages} />
      <Choices name="offers" legend={copy.offers} options={offers} />
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{copy.offerDetail}</span>
        <input name="offerDetail" maxLength={200} className={field} />
      </label>
      <Choices name="availability" legend={copy.availability} options={slots} />
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{copy.area}</span>
        <input name="area" maxLength={80} placeholder={copy.areaHint} className={field} />
      </label>
      {/* Honeypot: invisible to people, tempting to scripts. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="codeOfConduct"
          required
          className="mt-1 h-4 w-4 accent-action"
        />
        {copy.codeOfConduct}
      </label>
      {state.error ? (
        <p className="text-sm text-status-error-text" role="alert">
          {copy.errors[state.error as keyof MitmachenCopy['errors']] ?? copy.errors.FAILED}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary min-h-[44px]" disabled={pending}>
        {copy.submit}
      </button>
    </form>
  )
}
