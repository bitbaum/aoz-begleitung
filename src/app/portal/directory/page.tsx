import type { Metadata } from 'next'
import { asc, eq } from 'drizzle-orm'
import { Clock, ExternalLink, MapPin, Phone } from 'lucide-react'
import { PageHeader, EmptyState } from '@/components/ui/Page'
import { db, directoryEntry } from '@/lib/db'
import {
  CLIENT_VISIBLE_KINDS,
  COMMUNITY_LANGUAGES,
  COMMUNITY_LANGUAGE_ENDONYMS,
  isCommunityLanguage,
} from '@/lib/config/directory'
import { entryAttributes, filterDirectory } from '@/lib/directory/entries'
import { getRequestTranslator } from '@/lib/i18n/request'
import { directoryKindLabel } from '@/lib/i18n/community-labels'
import { requireResidentCookie } from '@/lib/portal-auth'
import { searchText } from '@/lib/search/text-search'
import { FilterBar, filterBarLabels } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('directory.title') }
}

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const LIST_SPEC = urlSpec([
  { key: 'kind', options: CLIENT_VISIBLE_KINDS },
  { key: 'lang', options: COMMUNITY_LANGUAGES },
  { key: 'newPatients', kind: 'flag' },
])

/**
 * Wichtige Adressen (B12) — read-only. City offices, doctors who take new
 * patients, in which languages. Only kinds marked `publicToClients`, only
 * active entries, and never the staff note.
 */
export default async function PortalDirectoryPage({ searchParams }: Props) {
  await requireResidentCookie('/login')
  const params = await searchParams
  const { t } = await getRequestTranslator()

  const listQuery = parseListQuery(params, LIST_SPEC)
  const kind = chosen(listQuery, 'kind') as (typeof CLIENT_VISIBLE_KINDS)[number] | undefined
  const language = chosen(listQuery, 'lang') as (typeof COMMUNITY_LANGUAGES)[number] | undefined
  const newPatients = chosen(listQuery, 'newPatients') === '1'

  const rows = await db.query.directoryEntry.findMany({
    where: eq(directoryEntry.active, true),
    columns: { staffNote: false, createdByUserId: false, updatedByUserId: false },
    orderBy: [asc(directoryEntry.name)],
  })
  const filtered = filterDirectory(rows, { kind, language, newPatients, audience: 'client' })
  const entries = searchText(filtered, listQuery.q, [
    { name: 'name', get: (row) => row.name },
    { name: 'town', get: (row) => row.town ?? '' },
  ])
  const filtering = Boolean(kind || language || newPatients || listQuery.q)
  const labels = filterBarLabels(t)
  const filterView = listkitFilterBar({
    path: '/portal/directory',
    params,
    spec: LIST_SPEC,
    query: listQuery,
    search: { label: t('directory.search') },
    facets: [
      {
        key: 'kind',
        label: t('directory.kindFilter'),
        anyLabel: t('directory.allKinds'),
        options: CLIENT_VISIBLE_KINDS.map((id) => ({
          value: id,
          label: directoryKindLabel(t, id),
        })),
      },
      {
        key: 'lang',
        label: t('directory.languageFilter'),
        display: 'select',
        anyLabel: t('directory.allLanguages'),
        options: COMMUNITY_LANGUAGES.map((code) => ({
          value: code,
          label: COMMUNITY_LANGUAGE_ENDONYMS[code],
        })),
      },
      {
        key: 'newPatients',
        label: t('directory.newPatientsOnly'),
        display: 'toggle',
        options: [{ value: '1', label: t('directory.newPatientsOnly') }],
      },
    ],
  })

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

      <FilterBar
        className="mb-6"
        labels={labels}
        view={filterView}
        result={`${labels.results}: ${entries.length}`}
      />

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
