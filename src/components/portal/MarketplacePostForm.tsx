'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import {
  MARKETPLACE_KINDS,
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_CATEGORY_LABEL_KEYS,
  MARKETPLACE_DEFAULT_REACH,
  MARKETPLACE_NATURE_LABEL_KEYS,
  MARKETPLACE_NATURES,
  MARKETPLACE_PHOTO_LIMITS,
  MARKETPLACE_PRICE_MAX_CHF,
  MARKETPLACE_REACH_LABEL_KEYS,
  MARKETPLACE_REACH_VALUES,
  MARKETPLACE_TEXT_LIMITS,
  natureOfKind,
} from '@/lib/config/marketplace'
import { createMarketplacePost } from '@/lib/actions/marketplace'
import { resizeImageToJpeg } from '@/lib/images/resize-client'
import { useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import type { MessageKey } from '@/lib/i18n'
import type { MarketplacePostKind } from '@/lib/db'
import { TextBox } from '@/components/ui/TextBox'

const CODE_KEYS: Record<string, MessageKey> = {
  PRICE_NOT_ALLOWED: 'marketplace.priceNotAllowed',
  PRICE_INVALID: 'marketplace.priceInvalid',
  SALES_OFF: 'marketplace.salesOff',
  CONTACT_NEEDED: 'marketplace.errorContact',
}

/**
 * Posting form for the marketplace.
 *
 * Client-side because the fields depend on the kind: the category list
 * narrows to the kind's half of the board, a price field exists ONLY for a
 * sale (a service has nowhere to type one — the server and the database
 * refuse it too), and a swap asks what the poster would like in return.
 *
 * Photos are resized in the browser and uploaded after the post exists, to a
 * route handler (three images can exceed the server-action body limit).
 *
 * Collapsed by default, so the page leads with what the house has going.
 */
export function MarketplacePostForm({
  kinds,
  startOpen = false,
}: {
  /** The kinds on offer (SELL only while the operator allows sales). */
  kinds: MarketplacePostKind[]
  startOpen?: boolean
}) {
  const t = useT()
  const errorText = useResidentError()
  const router = useRouter()
  const [open, setOpen] = useState(startOpen)
  const [kind, setKind] = useState<MarketplacePostKind>(kinds[0] ?? 'GIVE_AWAY')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nature = natureOfKind(kind)
  const categories = MARKETPLACE_CATEGORIES[nature]
  const config = MARKETPLACE_KINDS[kind]

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const photos = data
      .getAll('photos')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0)
      .slice(0, MARKETPLACE_PHOTO_LIMITS.maxPhotos)
    data.delete('photos')

    setBusy(true)
    setError(null)
    try {
      const result = await createMarketplacePost(data)
      if (!result.success) {
        setError(result.code ? t(CODE_KEYS[result.code]) : errorText(result.error))
        return
      }
      if (photos.length > 0 && result.id) {
        const upload = new FormData()
        for (const photo of photos) {
          const blob = await resizeImageToJpeg(
            photo,
            MARKETPLACE_PHOTO_LIMITS.clientMaxDimension,
            MARKETPLACE_PHOTO_LIMITS.clientJpegQuality,
          )
          upload.append('photo', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
        }
        const response = await fetch(`/api/portal/marketplace/posts/${result.id}/photos`, {
          method: 'POST',
          body: upload,
        })
        const body = await response.json().catch(() => ({ success: false }))
        if (!body.success) {
          // The post exists; say plainly what did not work rather than lose it.
          setError(t('marketplace.photoUploadFailed'))
          router.refresh()
          return
        }
      }
      form.reset()
      setKind(kinds[0] ?? 'GIVE_AWAY')
      setOpen(false)
      router.refresh()
    } catch {
      setError(t('error.generic'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full min-h-[44px] items-center justify-between gap-2 text-start"
      >
        <span className="text-lg font-semibold text-ui-text">{t('marketplace.postNew')}</span>
        <ChevronDown
          className={`w-5 h-5 shrink-0 text-ui-muted transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="mp-kind" className="label">
              {t('marketplace.formKind')}
            </label>
            <select
              id="mp-kind"
              name="kind"
              required
              className="input"
              value={kind}
              onChange={(event) => setKind(event.target.value as MarketplacePostKind)}
            >
              {MARKETPLACE_NATURES.map((group) => (
                <optgroup key={group} label={t(MARKETPLACE_NATURE_LABEL_KEYS[group])}>
                  {kinds
                    .filter((value) => MARKETPLACE_KINDS[value].nature === group)
                    .map((value) => (
                      <option key={value} value={value}>
                        {t(MARKETPLACE_KINDS[value].labelKey)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            {nature === 'SERVICE' ? (
              <p className="mt-1 text-xs text-ui-muted">{t('marketplace.servicesFree')}</p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="mp-title" className="label">
              {t('marketplace.formTitle')}
            </label>
            <input
              id="mp-title"
              name="title"
              required
              maxLength={MARKETPLACE_TEXT_LIMITS.title}
              className="input"
            />
          </div>

          <div className="sm:col-span-2">
            <TextBox
              label={t('marketplace.formDescription')}
              id="mp-description"
              name="description"
              required
              rows={3}
              maxLength={MARKETPLACE_TEXT_LIMITS.description}
            />
          </div>

          {/* Only a sale has a price field. Keyed on the kind so switching
              away from SELL drops a typed price instead of submitting it. */}
          {config.priced ? (
            <div key={`price-${kind}`}>
              <label htmlFor="mp-price" className="label">
                {t('marketplace.formPrice')}
              </label>
              <input
                id="mp-price"
                name="priceChf"
                type="number"
                inputMode="numeric"
                min={0}
                max={MARKETPLACE_PRICE_MAX_CHF}
                step={1}
                className="input numeric"
              />
              <p className="mt-1 text-xs text-ui-muted">{t('marketplace.formPriceHint')}</p>
            </div>
          ) : null}

          {config.swap ? (
            <div key={`swap-${kind}`} className="sm:col-span-2">
              <label htmlFor="mp-swap" className="label">
                {t('marketplace.formSwapWish')}
              </label>
              <input
                id="mp-swap"
                name="swapWish"
                maxLength={MARKETPLACE_TEXT_LIMITS.swapWish}
                className="input"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="mp-category" className="label">
              {t('marketplace.formCategory')}
            </label>
            {/* Keyed on the nature so switching between halves resets the
                choice rather than carrying a now-invalid value across. */}
            <select
              key={nature}
              id="mp-category"
              name="category"
              className="input"
              defaultValue="OTHER"
            >
              {categories.map((value) => (
                <option key={value} value={value}>
                  {t(MARKETPLACE_CATEGORY_LABEL_KEYS[value])}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mp-reach" className="label">
              {t('marketplace.formReach')}
            </label>
            <select
              id="mp-reach"
              name="reach"
              className="input"
              defaultValue={MARKETPLACE_DEFAULT_REACH}
            >
              {MARKETPLACE_REACH_VALUES.map((value) => (
                <option key={value} value={value}>
                  {t(MARKETPLACE_REACH_LABEL_KEYS[value])}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="mp-contact" className="label">
              {t('marketplace.formContact')}
            </label>
            <input
              id="mp-contact"
              name="contactNote"
              maxLength={MARKETPLACE_TEXT_LIMITS.contactNote}
              className="input"
            />
            <p className="mt-1 text-xs text-ui-muted">{t('marketplace.formContactHint')}</p>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="mp-photos" className="label">
              {t('marketplace.formPhotos')}
            </label>
            <input
              id="mp-photos"
              name="photos"
              type="file"
              multiple
              accept={MARKETPLACE_PHOTO_LIMITS.allowedMimeTypes.join(',')}
              className="input"
            />
            <p className="mt-1 text-xs text-ui-muted">{t('marketplace.formPhotosHint')}</p>
          </div>

          {error ? (
            <p role="alert" className="alert-error sm:col-span-2 text-sm">
              {error}
            </p>
          ) : null}

          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="btn-primary min-h-[44px] px-6">
              {busy ? t('action.saving') : t('marketplace.submit')}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-ghost min-h-[44px] px-4"
            >
              {t('action.cancel')}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
