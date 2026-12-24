import { PageHeader } from '@/components/ui/Page'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import { db, learningRecord, resident as residentTable } from '@/lib/db'
import { requireResidentCookie } from '@/lib/portal-auth'
import { getRequestTranslator } from '@/lib/i18n/request'
import { buildProfileLabels } from '@/lib/i18n/portal-surfaces'
import { careerTranslator } from '@/lib/i18n/career-labels'
import { knownLanguages, provenLevels } from '@/lib/client-facts/languages'
import { listCvFiles, loadCareerProfile } from '@/lib/career/data'
import { PhotoUploader } from '@/components/portal/PhotoUploader'
import { CareerProfileForm } from '@/components/portal/career/CareerProfileForm'
import { SuccessToast } from '@/components/ui/SuccessToast'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: careerTranslator(t)('title') }
}

/**
 * The client's career profile and CV. Theirs: every field optional, nothing
 * shown to staff without the sharing switch (except the support level, which
 * the page says), and a CV generated only from what they saved.
 */
export default async function PortalCareerPage() {
  const residentCode = await requireResidentCookie('/login')
  const { t } = await getRequestTranslator()
  const c = careerTranslator(t)
  const P = buildProfileLabels(t)

  const resident = await db.query.resident.findFirst({
    where: eq(residentTable.code, residentCode),
    columns: { id: true, code: true, displayName: true, languages: true },
    with: { photo: { columns: { updatedAt: true, mimeType: true } } },
  })
  if (!resident) redirect('/login')

  const [{ profile, exists }, files, tests] = await Promise.all([
    loadCareerProfile(resident.id),
    listCvFiles(resident.id),
    db.query.learningRecord.findMany({
      where: and(
        eq(learningRecord.residentId, resident.id),
        eq(learningRecord.kind, 'LANGUAGE_TEST'),
        eq(learningRecord.status, 'COMPLETED'),
      ),
      columns: { languageCode: true, cefrLevel: true },
    }),
  ])
  const levels = provenLevels(tests)
  // A first visit starts with the name we already have; the client can change it.
  const initial = exists ? profile : { ...profile, cvName: resident.displayName ?? null }
  const photoUsableOnCv =
    resident.photo?.mimeType === 'image/jpeg' || resident.photo?.mimeType === 'image/png'

  return (
    <div>
      <SuccessToast
        triggers={[
          { param: 'saved', message: c('savedToast') },
          { param: 'cvUploaded', message: c('cvUploadedToast') },
          { param: 'cvDeleted', message: c('cvDeletedToast') },
          { param: 'photoUpdated', message: P.photoUpdatedToast },
          { param: 'photoRemoved', message: P.photoRemovedToast },
        ]}
      />
      <div className="mb-6">
        <PageHeader
          title={c('title')}
          description={c('subtitle')}
          backHref="/portal/profile"
          backLabel={c('back')}
        />
      </div>

      <div className="card mb-6">
        <h2 className="text-lg font-semibold text-ui-text mb-1">{P.photoLabel}</h2>
        <p className="text-sm text-ui-muted mb-4">{c('photoHint')}</p>
        <PhotoUploader
          resident={{ id: resident.id, code: resident.code, displayName: resident.displayName }}
          photoVersion={resident.photo?.updatedAt?.toISOString() ?? null}
          returnTo="/portal/profile/career"
        />
      </div>

      <CareerProfileForm
        residentId={resident.id}
        initial={initial}
        knownLanguages={knownLanguages([...(resident.languages ?? []), ...Object.keys(levels)])}
        languageLevels={levels}
        saved={exists}
        hasPhoto={photoUsableOnCv}
        cvFiles={files.map((file) => ({
          id: file.id,
          fileName: file.fileName,
          mimeType: file.mimeType,
          createdAt: file.createdAt.toISOString(),
          uploadedByKind: file.uploadedByKind,
        }))}
      />
    </div>
  )
}
