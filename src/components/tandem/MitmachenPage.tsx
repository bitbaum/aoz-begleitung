import Link from 'next/link'
import { COMMUNITY_LANGUAGES, COMMUNITY_LANGUAGE_ENDONYMS } from '@/lib/config/directory'
import type { PublicLocaleId } from '@/lib/config/public-locales'
import { TANDEM_AVAILABILITY, TANDEM_OFFERS } from '@/lib/config/tandem'
import { mitmachenCopy } from '@/lib/tandem/public-copy'
import { VolunteerRegistrationForm } from './VolunteerRegistrationForm'

/** The public tandem page body, in one public language. */
export function MitmachenPage({ locale }: { locale: PublicLocaleId }) {
  const copy = mitmachenCopy(locale)
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-3">
        <h1 className="page-title">{copy.title}</h1>
        <p className="text-ui-muted">{copy.intro}</p>
      </header>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ui-text">{copy.howTitle}</h2>
        <ol className="list-decimal space-y-1 ps-5 text-sm text-ui-text">
          {copy.how.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ui-text">{copy.needsTitle}</h2>
        <ul className="list-disc space-y-1 ps-5 text-sm text-ui-text">
          {copy.needs.map((need) => (
            <li key={need}>{need}</li>
          ))}
        </ul>
      </section>
      <section className="card space-y-1">
        <h2 className="font-semibold text-ui-text">{copy.safeguardingTitle}</h2>
        <p className="text-sm text-ui-muted">{copy.safeguarding}</p>
      </section>
      <VolunteerRegistrationForm
        locale={locale}
        copy={copy}
        languages={COMMUNITY_LANGUAGES.map((value) => ({
          value,
          label: COMMUNITY_LANGUAGE_ENDONYMS[value],
        }))}
        offers={TANDEM_OFFERS.map((value) => ({ value, label: copy.offerLabels[value] }))}
        slots={TANDEM_AVAILABILITY.map((value) => ({ value, label: copy.slotLabels[value] }))}
      />
      <p className="text-sm">
        <Link href="/login" className="tap-target text-action hover:underline">
          {copy.startAgain}
        </Link>
      </p>
    </div>
  )
}
