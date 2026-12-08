import { eq } from 'drizzle-orm'
import { db, resident as residentTable } from '@/lib/db'
import { careerProfileHasContent, type CvFormatId, type CvLanguageId } from '@/lib/config/career'
import { buildCvModel, cvFileName } from './cv-model'
import { loadCareerProfile, loadCvPhoto } from './data'
import { renderCvDocx } from './cv-docx'
import { renderCvPdf } from './cv-pdf'

export const CV_MIME_TYPES: Record<CvFormatId, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

/**
 * Generate a client's CV from their profile. No access check here — the
 * route decides who may ask. Null when there is no profile with content:
 * a CV with only a name on it is not something to hand an employer.
 */
export async function generateCv(
  residentId: string,
  format: CvFormatId,
  language: CvLanguageId,
): Promise<{ bytes: Buffer; fileName: string; mimeType: string } | null> {
  const [{ profile, exists }, person] = await Promise.all([
    loadCareerProfile(residentId),
    db.query.resident.findFirst({
      where: eq(residentTable.id, residentId),
      columns: { displayName: true },
    }),
  ])
  if (!person || !exists || !careerProfileHasContent(profile)) return null

  const photo = profile.cvIncludePhoto ? await loadCvPhoto(residentId) : null
  const model = buildCvModel({
    profile,
    language,
    fallbackName: person.displayName,
    hasPhoto: photo !== null,
  })
  const bytes =
    format === 'pdf' ? await renderCvPdf(model, photo) : await renderCvDocx(model, photo)
  return { bytes, fileName: cvFileName(model, format), mimeType: CV_MIME_TYPES[format] }
}
