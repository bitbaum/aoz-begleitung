import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MitmachenPage } from '@/components/tandem/MitmachenPage'
import {
  PREFIXED_LOCALE_IDS,
  PUBLIC_DEFAULT_LOCALE,
  isPublicLocale,
} from '@/lib/config/public-locales'
import { mitmachenCopy } from '@/lib/tandem/public-copy'

/** `/en/mitmachen`, `/fr/mitmachen`. Every public language has complete copy. */
export const dynamicParams = false

export function generateStaticParams() {
  return PREFIXED_LOCALE_IDS.map((lang) => ({ lang }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>
}): Promise<Metadata> {
  const { lang } = await params
  return isPublicLocale(lang) ? { title: mitmachenCopy(lang).title } : {}
}

export default async function MitmachenLocalisedPage({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang } = await params
  if (!isPublicLocale(lang) || lang === PUBLIC_DEFAULT_LOCALE) notFound()
  return <MitmachenPage locale={lang} />
}
