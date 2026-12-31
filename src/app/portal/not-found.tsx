import Link from 'next/link'
import { getRequestTranslator } from '@/lib/i18n/request'

/** A link that leads nowhere any more: said in the reader's language, inside the portal. */
export default async function PortalNotFound() {
  const { t } = await getRequestTranslator()
  return (
    <div className="card py-10 text-center">
      <h1 className="text-lg font-semibold text-ui-text">{t('error.notFound')}</h1>
      <Link href="/portal" className="btn-primary mt-6 inline-flex min-h-[44px] items-center">
        {t('error.portalHome')}
      </Link>
    </div>
  )
}
