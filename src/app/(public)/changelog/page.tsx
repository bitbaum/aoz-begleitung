import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BRAND } from '@/lib/config/brand'
import { getChangelogDoc } from '@/lib/content/static-docs'
import 'bip-kit/styles.css'
import '@/lib/blog/blog.css'
import { parseRepoDocBlocks } from '@/lib/blog/blocks'
import { BlogPostBody } from '@/lib/blog/BlogPostBody'
import { formatCalendarDateLong } from '@/lib/utils/formatting'

export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: 'Was neu ist',
  description: 'Was sich im Produkt konkret verändert hat.',
}

export default function PublicChangelogPage() {
  if (!BRAND.features.productStory) notFound()
  const changelog = getChangelogDoc()

  return (
    <article className="mx-auto max-w-3xl">
      <header className="mb-10">
        <p className="eyebrow">Neuerungen</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-semibold text-ui-text">{changelog.title}</h1>
        <p className="mt-3 text-ui-muted max-w-2xl">
          Was dazugekommen ist, kurz und in Alltagssprache.
        </p>
        {changelog.lastModified ? (
          <p className="mt-3 text-sm text-ui-muted numeric">
            Stand:{' '}
            <time dateTime={changelog.lastModified}>
              {formatCalendarDateLong(changelog.lastModified)}
            </time>
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/roadmap" className="btn-outline">
            Was kommt
          </Link>
          <Link href="/blog" className="btn-outline">
            Blog
          </Link>
        </div>
      </header>

      <BlogPostBody blocks={parseRepoDocBlocks(changelog.body, 'docs')} />
    </article>
  )
}
