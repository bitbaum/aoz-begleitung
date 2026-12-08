import type { Metadata } from 'next'
import { getRequestTranslator } from '@/lib/i18n/request'
import { db, resident as residentTable } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { redirect } from 'next/navigation'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.preferences') }
}
import { RESIDENT_FACTORS } from '@/lib/config/resident-factors'
import { PreferencesForm } from './PreferencesForm'
import { requireResidentCookie } from '@/lib/portal-auth'
import { PageHeader } from '@/components/ui/Page'

const LANGUAGE_OPTIONS = (
  RESIDENT_FACTORS.languages as { options: readonly string[] }
).options.filter((c) => c !== 'OTHER')
const DIET_OPTIONS = (
  RESIDENT_FACTORS.dietaryNeeds as { options: readonly string[] }
).options.filter((c) => c !== 'NONE')

export const dynamic = 'force-dynamic'

export default async function PreferencesPage() {
  const residentCode = await requireResidentCookie('/portal')
  const { t } = await getRequestTranslator()

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
  })

  if (!resident) {
    redirect('/portal?error=account_not_found')
  }

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          title={t('nav.preferences')}
          description={t('preferences.subtitle')}
          backHref="/portal"
          backLabel={t('action.back')}
        />
      </div>

      <PreferencesForm
        // The person answers this form THEMSELVES. A fact staff have not
        // recorded yet ("noch nicht bekannt", null) starts at the form's
        // neutral starting point, and becomes an answer only when they save.
        resident={{
          sleepSchedule: resident.sleepSchedule ?? 'STANDARD',
          noiseTolerance: resident.noiseTolerance ?? 3,
          cleanlinessPractice: resident.cleanlinessPractice ?? 3,
          cleanlinessExpectation: resident.cleanlinessExpectation ?? 3,
          chaosTolerance: resident.chaosTolerance ?? 3,
          socialStyle: resident.socialStyle ?? 'MODERATE',
          privacyNeed: resident.privacyNeed ?? 3,
          smokingStatus: resident.smokingStatus ?? 'NON_SMOKER',
          petTolerance: resident.petTolerance ?? false,
          sharedBathroom: resident.sharedBathroom ?? false,
          sharedKitchen: resident.sharedKitchen ?? false,
          languages: resident.languages ?? [],
          dietaryNeeds: resident.dietaryNeeds ?? [],
          roommatePreferences: resident.roommatePreferences,
        }}
        languageOptions={[...LANGUAGE_OPTIONS]}
        dietOptions={[...DIET_OPTIONS]}
      />
    </div>
  )
}
