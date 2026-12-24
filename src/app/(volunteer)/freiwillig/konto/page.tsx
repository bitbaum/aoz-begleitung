import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import { AccountSecurity } from '@/components/auth/AccountSecurity'
import { PageHeader, SectionHeader } from '@/components/ui/Page'
import { getCurrentVolunteer } from '@/lib/auth'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { BRAND } from '@/lib/config/brand'
import { ACCOUNT_SECURITY_LABELS } from '@/lib/constants/labels'
import { db, tandemVolunteer } from '@/lib/db'
import { languageNames, offerNames, slotNames } from '@/lib/tandem/names'

export const metadata: Metadata = { title: 'Mein Konto' }
export const dynamic = 'force-dynamic'

/** What the coordination holds about this volunteer, and how they sign in. */
export default async function VolunteerAccountPage() {
  const me = await getCurrentVolunteer()
  if (!me) return null
  const profile = await db.query.tandemVolunteer.findFirst({
    where: eq(tandemVolunteer.userId, me.id),
    columns: { firstName: true, offers: true, languages: true, availability: true },
  })
  const facts = profile
    ? [
        ['Vorname', profile.firstName],
        ['Ich biete an', offerNames(profile.offers)],
        ['Sprachen', languageNames(profile.languages)],
        ['Zeit', slotNames(profile.availability)],
      ]
    : []

  return (
    <div className="space-y-6">
      <PageHeader title="Mein Konto" />
      {profile ? (
        <section className="card">
          <SectionHeader
            title="Mein Angebot"
            description="So stellt die Koordination Sie vor. Stimmt etwas nicht mehr? Sagen Sie es ihr."
          />
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="eyebrow">{label}</dt>
                <dd className="mt-1 text-sm text-ui-text">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {sharedAuthEnabled() ? (
        <AccountSecurity
          locale="de"
          accountPath="/freiwillig/konto"
          homePath="/freiwillig"
          words={{
            deletion: ACCOUNT_SECURITY_LABELS.deletion(BRAND.shortName),
            help: ACCOUNT_SECURITY_LABELS.help,
          }}
          simulated={me.isSimulated === true}
        />
      ) : (
        <p className="alert-info">{ACCOUNT_SECURITY_LABELS.unavailable}</p>
      )}
    </div>
  )
}
