'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, FileText, Trash2, Upload } from 'lucide-react'
import {
  careerProfileHasContent,
  CV_FORMAT_NAMES,
  CV_FORMATS,
  CV_LANGUAGE_ENDONYMS,
  CV_LANGUAGES,
  type CareerProfile,
  type CvLanguageId,
} from '@/lib/config/career'
import { DOCUMENT_MAX_BYTES } from '@/lib/config/documents'
import { CLIENT_CV_ACCEPT } from '@/lib/career/cv-upload'
import { buildCvModel, cvTextOutsidePdfFont } from '@/lib/career/cv-model'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import { careerTranslator, type CareerKey } from '@/lib/i18n/career-labels'

export interface CvFile {
  id: string
  fileName: string
  mimeType: string
  createdAt: string
  uploadedByKind: 'RESIDENT' | 'STAFF'
}

const UPLOAD_ERROR_KEYS: Record<string, CareerKey> = {
  missingFile: 'cvError.missingFile',
  tooLarge: 'cvError.tooLarge',
  wrongType: 'cvError.wrongType',
}

/** File formats accepted for upload, by name — identifiers, not words. */
const UPLOAD_FORMAT_NAMES = `${CV_FORMAT_NAMES.pdf}, ${CV_FORMAT_NAMES.docx}`

/**
 * The CV half of the career page: generate one from the saved profile, and
 * keep the CV files the client already has.
 *
 * Generating is a plain download link to the route that renders the file,
 * offered only once the profile is saved and unchanged — the CV is made from
 * what is stored, and a button that ignored unsaved edits would hand the
 * client a CV that does not say what their screen says.
 */
export function CvPanel({
  residentId,
  files,
  profile,
  canGenerate,
}: {
  residentId: string
  files: CvFile[]
  profile: CareerProfile
  canGenerate: boolean
}) {
  const router = useRouter()
  const t = useT()
  const c = careerTranslator(t)
  const locale = useLocale()
  const input = useRef<HTMLInputElement>(null)
  const [language, setLanguage] = useState<CvLanguageId>('de')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const hasContent = careerProfileHasContent(profile)
  const pdfCannotShowAll = useMemo(
    () =>
      cvTextOutsidePdfFont(
        buildCvModel({ profile, language, fallbackName: null, hasPhoto: false }),
      ),
    [profile, language],
  )

  async function upload(file: File) {
    setError(null)
    if (file.size > DOCUMENT_MAX_BYTES) return setError(c('cvError.tooLarge'))
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch('/api/portal/profile/cv', { method: 'POST', body: form })
      const body = await response.json().catch(() => ({}))
      if (!body.success) {
        setError(
          UPLOAD_ERROR_KEYS[body.code] ? c(UPLOAD_ERROR_KEYS[body.code]) : t('error.saveFailed'),
        )
        return
      }
      router.replace('/portal/profile/career?cvUploaded=true', { scroll: false })
      router.refresh()
    } catch {
      setError(t('error.saveFailed'))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove(id: string) {
    setError(null)
    setBusy(true)
    try {
      const response = await fetch('/api/portal/profile/cv', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const body = await response.json().catch(() => ({}))
      if (!body.success) {
        setError(body.code === 'notFound' ? t('error.notFound') : t('error.saveFailed'))
        return
      }
      router.replace('/portal/profile/career?cvDeleted=true', { scroll: false })
      router.refresh()
    } catch {
      setError(t('error.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const dateFormat = new Intl.DateTimeFormat(locale.intlTag, { dateStyle: 'medium' })

  return (
    <div className="space-y-6">
      <section className="card space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">{c('cvGenerateTitle')}</h2>
        {!canGenerate || !hasContent ? (
          <p className="text-sm text-ui-muted">{c('cvSaveFirst')}</p>
        ) : (
          <>
            <label className="block max-w-xs">
              <span className="label">{c('cvLanguageLabel')}</span>
              <select
                className="input"
                value={language}
                onChange={(e) => setLanguage(e.target.value as CvLanguageId)}
              >
                {CV_LANGUAGES.map((id) => (
                  <option key={id} value={id} lang={id}>
                    {CV_LANGUAGE_ENDONYMS[id]}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-3">
              {CV_FORMATS.map((format) => (
                <a
                  key={format}
                  className="btn-primary inline-flex items-center gap-2"
                  href={`/api/residents/${residentId}/cv?format=${format}&lang=${language}`}
                  download
                >
                  <Download className="h-4 w-4" aria-hidden />
                  {c('cvDownload')}
                  {': '}
                  {CV_FORMAT_NAMES[format]}
                </a>
              ))}
            </div>
            <p className="text-sm text-ui-muted">{c('cvEmptyNote')}</p>
            {pdfCannotShowAll && <p className="text-sm text-ui-muted">{c('cvPdfFontNote')}</p>}
          </>
        )}
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-ui-text">{c('cvFilesTitle')}</h2>
          <p className="text-sm text-ui-muted">{c('cvFilesHint')}</p>
        </div>
        {files.length === 0 ? (
          <p className="text-sm text-ui-muted">{c('cvFilesEmpty')}</p>
        ) : (
          <ul className="divide-y divide-ui-border">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-3 py-2">
                <FileText className="h-5 w-5 shrink-0 text-ui-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <a
                    className="block truncate text-sm text-brand-primary underline"
                    href={`/api/residents/${residentId}/documents/${file.id}`}
                  >
                    {file.fileName}
                  </a>
                  <span className="block text-xs text-ui-muted">
                    {dateFormat.format(new Date(file.createdAt))}
                    {file.uploadedByKind === 'STAFF' ? ` · ${c('cvFromTeam')}` : ''}
                  </span>
                </div>
                {file.uploadedByKind === 'RESIDENT' && (
                  <button
                    type="button"
                    className="btn-ghost inline-flex h-10 w-10 items-center justify-center"
                    aria-label={c('cvDelete')}
                    title={c('cvDelete')}
                    disabled={busy}
                    onClick={() => remove(file.id)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <input
          ref={input}
          type="file"
          accept={CLIENT_CV_ACCEPT}
          className="sr-only"
          id="cv-upload"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void upload(file)
          }}
        />
        <label
          htmlFor="cv-upload"
          className={`btn-outline inline-flex cursor-pointer items-center gap-2 ${busy ? 'pointer-events-none opacity-50' : ''}`}
        >
          <Upload className="h-4 w-4" aria-hidden />
          {busy ? c('cvUploading') : c('cvUpload')}
        </label>
        <p className="text-xs text-ui-muted">
          {c('cvMaxSize')} {UPLOAD_FORMAT_NAMES}
        </p>
        {error && (
          <div role="alert" className="alert-error">
            {error}
          </div>
        )}
      </section>
    </div>
  )
}
