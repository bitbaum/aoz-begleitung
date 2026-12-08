'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PHOTO_LIMITS } from '@/lib/config/profile'
import { resizeImageToJpeg } from '@/lib/images/resize-client'
import { ResidentAvatar } from '@/components/portal/ResidentAvatar'
import { useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import { buildProfileLabels } from '@/lib/i18n/portal-surfaces'

interface PhotoUploaderProps {
  resident: { id: string; code: string; displayName: string | null }
  photoVersion: string | null
  /** The page to return to after a change — the career page keeps its reader. */
  returnTo?: string
}

/**
 * Any phone photo works: the image is resized in the browser down to the
 * configured avatar dimension before upload, so the payload always fits the
 * server-side byte cap.
 */
function resizeToAvatar(file: File): Promise<Blob> {
  return resizeImageToJpeg(file, PHOTO_LIMITS.clientMaxDimension, PHOTO_LIMITS.clientJpegQuality)
}

export function PhotoUploader({
  resident,
  photoVersion,
  returnTo = '/portal/profile',
}: PhotoUploaderProps) {
  const router = useRouter()
  const t = useT()
  const errorText = useResidentError()
  const L = buildProfileLabels(t)
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError(null)
    setBusy(true)
    try {
      const blob = await resizeToAvatar(file)
      const formData = new FormData()
      formData.append('photo', new File([blob], 'avatar.jpg', { type: 'image/jpeg' }))

      const response = await fetch('/api/portal/profile/photo', { method: 'POST', body: formData })
      const body = await response.json()
      if (!body.success) {
        setError(errorText(body.error))
        return
      }
      router.push(`${returnTo}?photoUpdated=true`)
    } catch {
      setError(t('error.generic'))
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    setError(null)
    setBusy(true)
    try {
      const response = await fetch('/api/portal/profile/photo', { method: 'DELETE' })
      const body = await response.json()
      if (!body.success) {
        setError(errorText(body.error))
        return
      }
      router.push(`${returnTo}?photoRemoved=true`)
    } catch {
      setError(t('error.generic'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex items-center gap-4">
        <ResidentAvatar resident={resident} photoVersion={photoVersion} size="lg" />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="btn-outline"
          >
            {busy ? t('action.saving') : L.photoUpload}
          </button>
          {photoVersion && (
            <button type="button" onClick={handleRemove} disabled={busy} className="btn-ghost">
              {L.photoRemove}
            </button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_LIMITS.allowedMimeTypes.join(',')}
        onChange={handleFileChange}
        className="hidden"
        aria-label={L.photoUpload}
      />
      {error && (
        <div role="alert" className="alert-error mt-3">
          {error}
        </div>
      )}
    </div>
  )
}
