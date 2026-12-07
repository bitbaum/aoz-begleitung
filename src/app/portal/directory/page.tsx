import type { Metadata } from 'next'
import Link from 'next/link'
import { asc, eq } from 'drizzle-orm'
import { Clock, ExternalLink, MapPin, Phone } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/ui/Page'
import { db, directoryEntry } from '@/lib/db'
import {
  CLIENT_VISIBLE_KINDS,
  COMMUNITY_LANGUAGES,
  COMMUNITY_LANGUAGE_ENDONYMS,
  isCommunityLanguage,
  isDirectoryKind,
} from '@/lib/config/directory'
import { entryAttributes, filterDirectory } from '@/lib/directory/entries'
import { getRequestTranslator } from '@/lib/i18n/request'
import { directoryKindLabel } from '@/lib/i18n/community-labels'
import { requireResidentCookie } from '@/lib/portal-auth'
import { searchText } from '@/lib/search/text-search'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('directory.title') }
}

type Props = {
  searchParams: Promise<{ kind?: string; lang?: string; newPatients?: string; q?: string }>
}

/**
 * Wichtige Adressen (B12) — read-only. City offices, doctors who take new
 * patients, in which languages. Only kinds marked `publicToClients`, only
 * active entries, and never the staff note.
 */
export default async function PortalDirectoryPage({ searchParams }: Props) {
  await requireResidentCookie('/login')
  const params = await searchParams
  const { t } = await getRequestTranslator()

  const kind =
    params.kind && isDirectoryKind(params.kind) && CLIENT_VISIBLE_KINDS.includes(params.kind)
      ? params.kind
      : undefined
  const language = params.lang && isCommunityLanguage(params.lang) ? params.lang : undefined
  const newPatients = params.newPatients === '1'

  const rows = await db.query.directoryEntry.findMany({
    where: eq(directoryEntry.active, true),
    columns: { staffNote: false, createdByUserId: false, updatedByUserId: false },
    orderBy: [asc(directoryEntry.name)],
  })
  const filtered = filterDirectory(rows, { kind, language, newPatients, audience: 'client' })
  const entries = searchText(filtered, params.q, [
    { name: 'name', get: (row) => row.name },
    { name: 'town', get: (row) => row.town ?? '' },
  ])
  const filtering = Boolean(kind || language || newPatients || params.q)

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <PageHeader
          title={t('directory.title')}
          description={t('directory.subtitle')}
          backHref="/portal"
          backLabel={t('action.back')}
        />
      </div>

      <form method="get" className="card mb-6 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{t('directory.kindFilter')}</span>
          <select name="kind" defaultValue={kind ?? ''} className="input min-h-[44px] w-full">
            <option value="">{t('directory.allKinds')}</option>
            {CLIENT_VISIBLE_KINDS.map((id) => (
              <option key={id} value={id}>
                {directoryKindLabel(t, id)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-ui-muted">{t('directory.languageFilter')}</span>
          <select name="lang" defaultValue={language ?? ''} className="input min-h-[44px] w-full">
            <option value="">{t('directory.allLanguages')}</option>
            {COMMUNITY_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {COMMUNITY_LANGUAGE_ENDONYMS[code]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="text-ui-muted">{t('directory.search')}</span>
          <input name="q" defaultValue={params.q ?? ''} className="input min-h-[44px] w-full" />
        </label>
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="newPatients"
            value="1"
            defaultChecked={newPatients}
            className="h-4 w-4 accent-brand-primary"
          />
          {t('directory.newPatientsOnly')}
        </label>
        <div className="flex items-center justify-end gap-2">
          {filtering ? (
            <Link
              href="/portal/directory"
              className="btn-ghost min-h-[44px] inline-flex items-center"
            >
              {t('empty.clearFilters')}
            </Link>
          ) : null}
          <button type="submit" className="btn-primary min-h-[44px]">
            {t('directory.apply')}
          </button>
        </div>
      </form>

      {entries.length === 0 ? (
        <EmptyState title={filtering ? t('empty.filtered') : t('directory.empty')} />
      ) : (
        <ul className="space-y-4">
          {entries.map((entry) => {
            const attributes = entryAttributes(entry)
            return (
              <li key={entry.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-ui-text">{entry.name}</h2>
                    <p className="text-xs text-ui-muted">{directoryKindLabel(t, entry.kind)}</p>
                  </div>
                  {attributes.takesNewPatients ? (
                    <span className="badge badge-active">{t('directory.takesNewPatients')}</span>
                  ) : null}
                </div>
                <div className="mt-3 space-y-1.5 text-sm text-ui-muted">
                  {entry.address || entry.town ? (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {[entry.address, entry.town].filter(Boolean).join(', ')}
                    </p>
                  ) : null}
                  {entry.openingHours ? (
                    <p className="flex items-center gap-1.5">
                      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {entry.openingHours}
                    </p>
                  ) : null}
                  {entry.languages.length > 0 ? (
                    <p>
                      {t('directory.languagesSpoken')}{' '}
                      {entry.languages
                        .map((code) =>
                          isCommunityLanguage(code) ? COMMUNITY_LANGUAGE_ENDONYMS[code] : code,
                        )
                        .join(' · ')}
                    </p>
                  ) : null}
                </div>
                {entry.phone || entry.website ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    {entry.phone ? (
                      <a
                        href={`tel:${entry.phone.replace(/\s/g, '')}`}
                        className="btn btn-outline text-sm inline-flex items-center gap-2"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        <span className="numeric">{entry.phone}</span>
                      </a>
                    ) : null}
                    {entry.website ? (
                      <a
                        href={entry.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline text-sm inline-flex items-center gap-2"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        {t('directory.website')}
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
