import type { Translator } from '@/lib/i18n'
import { eligibilityText } from '@/lib/i18n/opportunity-labels'
import {
  ELIGIBILITY_TONE,
  ELIGIBILITY_TONE_CHIPS,
  OFFICIAL_PERMIT_SOURCES,
  type EligibilityLabelId,
} from '@/lib/config/work-permits'
import type { MessageKey } from '@/lib/i18n/dictionaries/de'
import { BRAND } from '@/lib/config/brand'

const SOURCE_KEYS: Record<(typeof OFFICIAL_PERMIT_SOURCES)[number]['id'], MessageKey> = {
  zh: 'board.sourceZh',
  sem: 'board.sourceSem',
  aozGep: 'board.sourceAozGep',
}

/**
 * What usually applies to this place with the reader's permit — a label,
 * never a verdict. @see lib/config/work-permits.ts
 */
export function EligibilityChip({
  t,
  label,
  statement = null,
}: {
  t: Translator
  label: EligibilityLabelId
  /**
   * The listing's own permit sentence, shown INSTEAD of the label when no
   * permit is on file — one statement per card, never two near-identical ones.
   */
  statement?: { text: string; className: string } | null
}) {
  return statement ? (
    <span className={statement.className}>{statement.text}</span>
  ) : (
    <span className={ELIGIBILITY_TONE_CHIPS[ELIGIBILITY_TONE[label]]}>
      {eligibilityText(t, label)}
    </span>
  )
}

/** «Check with your team before you start», and the official pages. */
export function EligibilityNote({ t }: { t: Translator }) {
  return (
    <div className="mt-3 space-y-1">
      <p className="text-xs text-ui-muted">{t('board.checkFirst')}</p>
      <details className="text-xs text-ui-muted">
        <summary className="inline-flex min-h-[44px] cursor-pointer items-center">
          {t('board.sourcesLabel')}
        </summary>
        <ul className="space-y-1 pb-2">
          {OFFICIAL_PERMIT_SOURCES.map((source) => (
            <li key={source.id}>
              <a
                href={source.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center text-action hover:underline"
              >
                {/* «0» is the organisation's name (design-system: never spelled in copy). */}
                {t(SOURCE_KEYS[source.id]).replace('«0»', BRAND.orgName)}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
