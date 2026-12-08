import type { Metadata } from 'next'
import Link from 'next/link'
import { asc, eq } from 'drizzle-orm'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState, ListShell, PageHeader, PageShell } from '@/components/ui/Page'
import { DirectoryEntryForm } from '@/components/directory/DirectoryEntryForm'
import { requirePermission } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { setDirectoryEntryActive } from '@/lib/actions/directory'
import {
  COMMUNITY_LANGUAGES,
  COMMUNITY_LANGUAGE_ENDONYMS,
  DIRECTORY_ATTRIBUTE_LABELS,
  DIRECTORY_KINDS,
  DIRECTORY_KIND_LABELS,
  isCommunityLanguage,
  isDirectoryKind,
} from '@/lib/config/directory'
import { db, directoryEntry } from '@/lib/db'
import { entryAttributes, filterDirectory } from '@/lib/directory/entries'
import { searchText } from '@/lib/search/text-search'
import { viewerWorld } from '@/lib/simulation/world'

export const metadata: Metadata = { title: 'Adressverzeichnis' }
export const dynamic = 'force-dynamic'

type Props = {
  searchParams: Promise<{ kind?: string; lang?: string; q?: string; edit?: string; neu?: string }>
}

/**
 * The directory (B12): one list of the organisations and professionals
 * everyone deals with, instead of the same dentist typed forty times.
 * Search through searchkit, filter by kind and language.
 *
 * Shared REAL reference data in both worlds: a /demo persona reads the same
 * directory, but is not offered (and cannot perform) a write — see
 * `assertRealWorldWriter` in lib/actions/directory.ts.
 */
export default async function DirectoryAdminPage({ searchParams }: Props) {
  const viewer = await requirePermission('directory:read')
  const canWrite = hasPermission(viewer, 'directory:write') && !viewerWorld(viewer)
  const params = await searchParams
  const kind = params.kind && isDirectoryKind(params.kind) ? params.kind : undefined
  const language = params.lang && isCommunityLanguage(params.lang) ? params.lang : undefined

  const rows = await db.query.directoryEntry.findMany({ orderBy: [asc(directoryEntry.name)] })
  const entries = searchText(
    filterDirectory(rows, { kind, language, audience: 'staff' }),
    params.q,
    [
      { name: 'name', get: (row) => row.name },
      { name: 'town', get: (row) => row.town ?? '' },
      { name: 'phone', get: (row) => row.phone ?? '' },
    ],
  )
  const editing =
    canWrite && params.edit
      ? await db.query.directoryEntry.findFirst({ where: eq(directoryEntry.id, params.edit) })
      : undefined

  return (
    <PageShell>
      <PageHeader
        title="Adressverzeichnis"
        description="Ämter, Praxen, Versicherungen und Partner — einmal erfasst, für alle korrekt."
        actions={
          canWrite ? (
            <ButtonLink href="/directory?neu=1" variant="primary">
              Eintrag hinzufügen
            </ButtonLink>
          ) : null
        }
      />

      {canWrite && (params.neu || editing) ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-ui-text">
            {editing ? 'Eintrag bearbeiten' : 'Neuer Eintrag'}
          </h2>
          <DirectoryEntryForm
            key={editing?.id ?? 'new'}
            entry={editing ? { ...editing, attributes: entryAttributes(editing) } : undefined}
          />
        </section>
      ) : null}

      <form method="get" className="card grid gap-3 md:grid-cols-4">
        <input
          name="q"
          defaultValue={params.q ?? ''}
          placeholder="Suchen…"
          className="input md:col-span-2"
        />
        <select name="kind" defaultValue={kind ?? ''} className="input">
          <option value="">Alle Arten</option>
          {DIRECTORY_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
        <select name="lang" defaultValue={language ?? ''} className="input">
          <option value="">Alle Sprachen</option>
          {COMMUNITY_LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {COMMUNITY_LANGUAGE_ENDONYMS[code]}
            </option>
          ))}
        </select>
        <div className="flex gap-2 md:col-span-4">
          <button type="submit" className="btn btn-outline">
            Filtern
          </button>
          <Link href="/directory" className="btn btn-ghost">
            Zurücksetzen
          </Link>
        </div>
      </form>

      {entries.length === 0 ? (
        <EmptyState
          title="Keine Einträge"
          description="Noch nichts erfasst, oder der Filter ist zu eng."
        />
      ) : (
        <ListShell>
          {entries.map((entry) => {
            const attributes = entryAttributes(entry)
            return (
              <div
                key={entry.id}
                // An anchor, so a listing linked to this entry can point at it.
                id={`entry-${entry.id}`}
                className="flex scroll-mt-24 flex-wrap items-start justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ui-text">
                    {entry.name}
                    {!entry.active ? (
                      <span className="badge badge-inactive ms-2">Archiviert</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-ui-muted">
                    {isDirectoryKind(entry.kind) ? DIRECTORY_KIND_LABELS[entry.kind] : entry.kind}
                    {entry.town ? ` · ${entry.town}` : ''}
                    {entry.phone ? ` · ${entry.phone}` : ''}
                  </p>
                  {entry.languages.length > 0 ? (
                    <p className="text-xs text-ui-muted">
                      Sprachen:{' '}
                      {entry.languages
                        .map((c) => (isCommunityLanguage(c) ? COMMUNITY_LANGUAGE_ENDONYMS[c] : c))
                        .join(', ')}
                    </p>
                  ) : null}
                  {Object.keys(attributes).length > 0 ? (
                    <p className="text-xs text-ui-muted">
                      {Object.keys(attributes)
                        .map((key) => DIRECTORY_ATTRIBUTE_LABELS[key] ?? key)
                        .join(' · ')}
                    </p>
                  ) : null}
                  {entry.staffNote ? (
                    <p className="mt-1 text-xs text-ui-muted">Notiz: {entry.staffNote}</p>
                  ) : null}
                </div>
                {canWrite ? (
                  <div className="flex gap-2">
                    <ButtonLink href={`/directory?edit=${entry.id}`} variant="outline">
                      Bearbeiten
                    </ButtonLink>
                    <form action={setDirectoryEntryActive.bind(null, entry.id, !entry.active)}>
                      <button type="submit" className="btn btn-ghost">
                        {entry.active ? 'Archivieren' : 'Wiederherstellen'}
                      </button>
                    </form>
                  </div>
                ) : null}
              </div>
            )
          })}
        </ListShell>
      )}
    </PageShell>
  )
}
