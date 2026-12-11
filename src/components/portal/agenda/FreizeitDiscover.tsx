import { ExternalLink, Ticket } from 'lucide-react'
import type { Translator } from '@/lib/i18n'
import { FREIZEIT_SOURCES, KULTURLEGI, freizeitSourceKey } from '@/lib/config/freizeit-sources'

/**
 * «Mehr entdecken»: the KulturLegi first — it makes most of the rest
 * affordable — then the places that list free time in Zürich, each with one
 * line in the reader's language. Links open the source itself; nothing here is
 * imported (`config/freizeit-sources.ts`).
 */
export function FreizeitDiscover({ t }: { t: Translator }) {
  return (
    <section className="space-y-4" aria-labelledby="freizeit-discover">
      <div className="card border-2 border-brand-primary">
        <div className="flex items-start gap-3">
          <Ticket className="h-6 w-6 shrink-0 text-brand-primary" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-ui-text">{t('freizeit.kulturlegiTitle')}</h2>
            <p className="mt-1 text-sm text-ui-text">{t('freizeit.kulturlegiBody')}</p>
            <a
              href={KULTURLEGI.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary mt-3 min-h-[44px] inline-flex items-center gap-2"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {t('freizeit.kulturlegiCta')}
            </a>
          </div>
        </div>
      </div>

      <h2 id="freizeit-discover" className="text-lg font-semibold text-ui-text">
        {t('freizeit.discoverTitle')}
      </h2>
      <p className="text-sm text-ui-muted">{t('freizeit.discoverIntro')}</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FREIZEIT_SOURCES.map((source) => (
          <li key={source.id}>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="card flex h-full min-h-[44px] flex-col gap-1 hover:border-brand-primary"
            >
              <span className="flex items-center gap-2 font-medium text-brand-primary">
                {source.name}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="text-sm text-ui-muted">{t(freizeitSourceKey(source.id))}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
