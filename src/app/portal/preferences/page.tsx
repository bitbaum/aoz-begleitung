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
import { loadCareerProfile } from '@/lib/career/data'
import { knownLanguages } from '@/lib/client-facts/languages'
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

  const { profile: career } = await loadCareerProfile(resident.id)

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
        // The person answers this form THEMSELVES. A fact nobody has recorded
        // yet (null) shows as «Noch nicht bekannt» and stays unknown when the
        // form is saved unchanged — never a neutral guess stored as an answer.
        resident={{
          sleepSchedule: resident.sleepSchedule,
          noiseTolerance: resident.noiseTolerance,
          cleanlinessPractice: resident.cleanlinessPractice,
          cleanlinessExpectation: resident.cleanlinessExpectation,
          chaosTolerance: resident.chaosTolerance,
          socialStyle: resident.socialStyle,
          privacyNeed: resident.privacyNeed,
          smokingStatus: resident.smokingStatus,
          petTolerance: resident.petTolerance,
          sharedBathroom: resident.sharedBathroom,
          sharedKitchen: resident.sharedKitchen,
          // Not ticked here yet, but written in the CV: start from that.
          languages: resident.languages?.length
            ? resident.languages
            : knownLanguages(null, career.languages),
          dietaryNeeds: resident.dietaryNeeds ?? [],
          roommatePreferences: resident.roommatePreferences,
        }}
        languageOptions={[...LANGUAGE_OPTIONS]}
        dietOptions={[...DIET_OPTIONS]}
      />
    </div>
  )
}
