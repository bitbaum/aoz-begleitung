import type { Metadata } from 'next'
import { MitmachenPage } from '@/components/tandem/MitmachenPage'
import { mitmachenCopy } from '@/lib/tandem/public-copy'

export const metadata: Metadata = { title: mitmachenCopy('de').title }

/** German keeps the unprefixed URL, like `/willkommen`. */
export default function MitmachenGermanPage() {
  return <MitmachenPage locale="de" />
}
