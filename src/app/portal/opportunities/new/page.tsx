import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPortalResident } from '@/lib/portal-auth'
import { PageHeader } from '@/components/ui/Page'
import { TextBox } from '@/components/ui/TextBox'
import { getRequestTranslator } from '@/lib/i18n/request'
import { submitFoundListing } from '@/lib/actions/board'
import { AI_DISCLOSURE_HREF } from '@/lib/config/ai-disclosure'
import { FOUND_PHOTO_TYPES, FOUND_TEXT_MAX, FOUND_URL_MAX } from '@/lib/opportunities/found'
import type { MessageKey } from '@/lib/i18n/dictionaries/de'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('board.foundTitle') }
}
export const dynamic = 'force-dynamic'

const ERROR_KEYS: Record<string, MessageKey> = {
  empty: 'board.foundErrorEmpty',
  badUrl: 'board.foundErrorBadUrl',
  tooLong: 'board.foundErrorTooLong',
  photoTooLarge: 'board.foundErrorPhotoTooLarge',
  photoType: 'board.foundErrorPhotoType',
  demo: 'board.foundErrorDemo',
  busy: 'board.foundErrorBusy',
  failed: 'opportunities.errorFailed',
}

/**
 * «Ich habe etwas gefunden» (B4), at `/new` because it is a creation page (a verb, reached from the board, not a menu destination): a link, pasted text or a photo of a notice.
 * It becomes a draft the right desk reviews; published, everyone sees it —
 * without the finder's name. The AI drafting is said here, before sending.
 */
export default async function FoundListingPage(props: {
  searchParams: Promise<{ error?: string }>
}) {
  const resident = await getPortalResident()
  if (!resident) redirect('/login')
  const { t } = await getRequestTranslator()
  const { error } = await props.searchParams
  const errorKey = error ? ERROR_KEYS[error] : undefined

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('board.foundTitle')}
        description={t('board.foundLead')}
        backHref="/portal/opportunities"
        backLabel={t('board.back')}
      />

      {errorKey ? (
        <p className="alert-error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      <form action={submitFoundListing} className="card space-y-4">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium text-ui-text">{t('board.foundUrl')}</span>
          <input
            name="url"
            type="url"
            inputMode="url"
            maxLength={FOUND_URL_MAX}
            placeholder={t('board.foundUrlPlaceholder')}
            className="input min-h-[44px]"
          />
        </label>
        <TextBox label={t('board.foundText')} name="text" maxLength={FOUND_TEXT_MAX} rows={5} />
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium text-ui-text">{t('board.foundPhoto')}</span>
          <input
            name="photo"
            type="file"
            accept={FOUND_PHOTO_TYPES.join(',')}
            capture="environment"
            className="block w-full text-sm"
          />
        </label>
        <p className="text-xs text-ui-muted">
          {t('board.foundAi')}{' '}
          <Link
            href={AI_DISCLOSURE_HREF}
            className="inline-flex min-h-[44px] items-center text-brand-primary hover:underline"
          >
            {t('board.foundAiMore')}
          </Link>
        </p>
        <button type="submit" className="btn-primary">
          {t('board.foundSubmit')}
        </button>
      </form>
    </div>
  )
}
