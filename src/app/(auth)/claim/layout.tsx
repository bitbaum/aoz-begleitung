import type { Metadata } from 'next'
import { APP_LABELS } from '@/lib/constants/labels'
import { getRequestTranslator } from '@/lib/i18n/request'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('claim.title'), description: APP_LABELS.metaDescription }
}

export default function ClaimLayout({ children }: { children: React.ReactNode }) {
  return children
}
