import { Download, Upload } from 'lucide-react'
import Link from '@/components/ui/Link'
import { AuditTrail } from '@/components/admin/AuditTrail'
import { FilterBar, STAFF_FILTER_LABELS } from '@/components/lists/FilterBar'
import { chosen, listkitFilterBar, parseListQuery, urlSpec } from '@/components/lists/filter-model'
import { SectionHeader } from '@/components/ui/Page'
import { getRecentAuditLogs, type AuditEntity } from '@/lib/audit'
import type { AuthUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { AUDIT_LABELS as A } from '@/lib/constants/labels'
import { OFFICE_BASE } from '@/lib/office/office'

/** What is worth filtering by. Views opened as a colleague come first: this list is what keeps them honest. */
const FILTERS: AuditEntity[] = ['STAFF_USER', 'PLACEMENT', 'RESIDENT', 'INCIDENT', 'HOUSING_UNIT']
const LIST_SPEC = urlSpec([{ key: 'entity', options: FILTERS }])
const SHOWN = 100

const EXPORTS = [
  { href: '/api/export/residents', label: 'Personen' },
  { href: '/api/export/placements', label: 'Zuteilungen' },
  { href: '/api/export/incidents', label: 'Vorfälle' },
  { href: '/api/export/satisfaction', label: 'Zufriedenheit' },
]

type Params = Record<string, string | string[] | undefined>

/** Who changed what, and how data gets in and out. */
export async function RecordsScreen({ viewer, params }: { viewer: AuthUser; params: Params }) {
  const query = parseListQuery(params, LIST_SPEC)
  const active = chosen(query, 'entity') as AuditEntity | undefined
  const entries = await getRecentAuditLogs(viewer, SHOWN, active)

  return (
    <div className="space-y-10">
      <section data-guide="export" className="space-y-3">
        <SectionHeader
          title="Daten herunterladen"
          description="Als CSV-Datei für Excel. Angaben, die Personen selbst erfasst haben, sind nie dabei."
        />
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map((file) => (
            <a key={file.href} href={file.href} className="btn-outline">
              <Download className="h-4 w-4" aria-hidden="true" />
              {file.label}
            </a>
          ))}
          {hasPermission(viewer, 'import:write') && (
            <Link href="/residents/import" className="btn-ghost">
              <Upload className="h-4 w-4" aria-hidden="true" />
              Personen importieren
            </Link>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeader title={A.title} description={A.subtitle} />
        <FilterBar
          labels={STAFF_FILTER_LABELS}
          view={listkitFilterBar({
            path: `${OFFICE_BASE}/records`,
            params,
            spec: LIST_SPEC,
            query,
            facets: [
              {
                key: 'entity',
                label: 'Bereich',
                anyLabel: A.filterAll,
                options: FILTERS.map((id) => ({ value: id, label: A.entities[id] })),
              },
            ],
          })}
        />
        {active === 'STAFF_USER' && <p className="text-sm text-ui-muted">{A.impersonationHint}</p>}
        <div data-guide="records" className="card">
          <AuditTrail entries={entries} />
        </div>
      </section>
    </div>
  )
}
