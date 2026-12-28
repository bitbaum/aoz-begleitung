import { BRAND } from '@/lib/config/brand'
import type { Metadata } from 'next'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { requirePermission } from '@/lib/auth'
import { DISCOUNT_CARD, FREIZEIT_SOURCES } from '@/lib/config/freizeit-sources'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Freizeit-Quellen' }

const TOPIC_LABELS: Record<(typeof FREIZEIT_SOURCES)[number]['topic'], string> = {
  agenda: 'Agenda',
  culture: 'Kultur',
  sport: 'Sport',
  learning: 'Lernen',
  youth: 'Jugend',
  meet: 'Leute treffen',
}

/**
 * The sources behind «Mehr entdecken» in the portal, and what the feed check
 * found for each. Reference config only — no client data, so no world filter
 * is needed. Reached from the catalogue's activities page.
 */
export default async function FreizeitSourcesPage() {
  await requirePermission('activities:read')
  const rows = [
    ...FREIZEIT_SOURCES.map((source) => ({ ...source, topicLabel: TOPIC_LABELS[source.topic] })),
    { id: 'kulturlegi', ...DISCOUNT_CARD, topicLabel: 'Vergünstigung' },
  ]
  return (
    <PageShell>
      <PageHeader
        title="Freizeit-Quellen"
        description={`Wo Freizeitangebote in der Region stehen. ${BRAND.clientTermPlural} sehen diese Quellen im Portal unter «Mehr entdecken». Keine Quelle hat einen offiziellen Feed mit Daten — Angebote werden per Link übernommen: Link einfügen, die KI-Hilfe füllt den Entwurf, eine Person prüft und veröffentlicht.`}
        backHref="/activities"
        backLabel="Aktivitäten"
      />
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <a
                href={row.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-action hover:underline"
              >
                {row.name}
              </a>
              <span className="chip chip-neutral">{row.topicLabel}</span>
            </div>
            <p className="mt-1 text-sm text-ui-muted">Feed: {row.feed}</p>
          </li>
        ))}
      </ul>
    </PageShell>
  )
}
