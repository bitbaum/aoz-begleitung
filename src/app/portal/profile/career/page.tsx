import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { ArrowLeft } from 'lucide-react'
import { db, resident as residentTable } from '@/lib/db'
import { requireResidentCookie } from '@/lib/portal-auth'
import { getRequestTranslator } from '@/lib/i18n/request'
import { buildProfileLabels } from '@/lib/i18n/portal-surfaces'
import { careerTranslator } from '@/lib/i18n/career-labels'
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
    columns: { id: true, code: true, displayName: true },
    with: { photo: { columns: { updatedAt: true, mimeType: true } } },
  })
  if (!resident) redirect('/login')

  const [{ profile, exists }, files] = await Promise.all([
    loadCareerProfile(resident.id),
    listCvFiles(resident.id),
  ])
  const photoUsableOnCv =
    resident.photo?.mimeType === 'image/jpeg' || resident.photo?.mimeType === 'image/png'

  return (
    <div className="mx-auto max-w-2xl">
      <SuccessToast
        triggers={[
          { param: 'saved', message: c('savedToast') },
          { param: 'cvUploaded', message: c('cvUploadedToast') },
          { param: 'cvDeleted', message: c('cvDeletedToast') },
          { param: 'photoUpdated', message: P.photoUpdatedToast },
          { param: 'photoRemoved', message: P.photoRemovedToast },
        ]}
      />
      <Link
        href="/portal/profile"
        className="inline-flex items-center gap-1 text-sm text-ui-muted hover:text-ui-text"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
        {c('back')}
      </Link>
      <div className="mb-6 mt-2">
        <h1 className="text-xl sm:text-2xl font-bold text-ui-text">{c('title')}</h1>
        <p className="text-ui-muted mt-1">{c('subtitle')}</p>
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
        initial={profile}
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
