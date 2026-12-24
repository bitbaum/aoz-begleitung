/**
 * The rule book, rendered as one document rather than two lists.
 *
 * Each AOZ rule appears with whatever this house decided underneath it. That
 * nesting is the point: a resident can always see which AOZ rule a house rule
 * sits under, and which topics are still open for the house to decide. Staff
 * and residents render the same component, so they are never looking at
 * different versions of the rules.
 */

import { Glyph } from '@/components/ui/Glyph'
import { Card } from '@/components/ui'
import { RULE_CATEGORY_ICONS } from '@/lib/config/house-rules'
import type { RuleBook, RuleLike } from '@/lib/governance/rules'
import { createTranslator, DEFAULT_LOCALE, type Translator } from '@/lib/i18n'
import {
  delegationDescription,
  delegationLabel,
  orgText,
  ruleCategoryLabel,
} from '@/lib/i18n/governance-labels'

interface RuleBookViewProps {
  ruleBook: RuleBook
  /** Rule ids this viewer has not yet confirmed reading. */
  outstandingRuleIds?: string[]
  /** Rendered under each rule — e.g. an acknowledge button or staff actions. */
  renderRuleActions?: (rule: RuleLike) => React.ReactNode
  /** Rendered under an AOZ topic the house may still legislate on. */
  renderOpenTopicAction?: (orgRule: RuleLike) => React.ReactNode
  /**
   * The reader's translator. The portal passes the resident's; staff pages
   * leave it out and get German, which is what they read.
   */
  t?: Translator
}

const DELEGATION_BADGE_CLASS: Record<string, string> = {
  FIXED: 'bg-status-error/10 text-status-error-text',
  UNIT_MAY_STRENGTHEN: 'bg-status-warning/15 text-status-warning-text',
  UNIT_DECIDES: 'bg-status-success/15 text-status-success-text',
}

export function RuleBookView({
  ruleBook,
  outstandingRuleIds = [],
  renderRuleActions,
  renderOpenTopicAction,
  t = createTranslator(DEFAULT_LOCALE),
}: RuleBookViewProps) {
  const outstanding = new Set(outstandingRuleIds)

  return (
    <div className="space-y-8">
      {ruleBook.sections.map((section) => (
        <section key={section.category} aria-labelledby={`rules-${section.category}`}>
          <h2
            id={`rules-${section.category}`}
            className="mb-3 flex items-center gap-2 text-lg font-semibold text-ui-text"
          >
            <Glyph name={RULE_CATEGORY_ICONS[section.category]} className="h-5 w-5 text-action" />
            {ruleCategoryLabel(t, section.category)}
          </h2>

          <div className="space-y-4">
            {section.entries.map((entry) => (
              <Card key={entry.orgRule.id}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-ui-text">{entry.orgRule.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-ui-muted">{entry.orgRule.body}</p>
                  </div>
                  <span
                    className={`badge shrink-0 ${DELEGATION_BADGE_CLASS[entry.orgRule.delegation]}`}
                    title={delegationDescription(t, entry.orgRule.delegation)}
                  >
                    {delegationLabel(t, entry.orgRule.delegation)}
                  </span>
                </div>

                {outstanding.has(entry.orgRule.id) && (
                  <UnreadMarker text={t('governance.unread')} />
                )}
                {renderRuleActions?.(entry.orgRule)}

                {entry.unitRules.length > 0 && (
                  <ul className="mt-4 space-y-3 border-l-2 border-action/30 pl-4">
                    {entry.unitRules.map((rule) => (
                      <li key={rule.id}>
                        <p className="text-sm font-medium text-ui-text">
                          {rule.title}
                          <span className="ms-2 badge bg-action/10 text-action">
                            {t('governance.houseRule')}
                          </span>
                        </p>
                        <p className="mt-1 text-sm leading-6 text-ui-muted">{rule.body}</p>
                        {outstanding.has(rule.id) && <UnreadMarker text={t('governance.unread')} />}
                        {renderRuleActions?.(rule)}
                      </li>
                    ))}
                  </ul>
                )}

                {entry.houseMayDecide && entry.unitRules.length === 0 && (
                  <div className="mt-4 rounded-md bg-ui-subtle p-3">
                    <p className="text-sm text-ui-muted">
                      {entry.orgRule.delegation === 'UNIT_DECIDES'
                        ? t('governance.topicOpen')
                        : t('governance.topicMayStrengthen')}
                    </p>
                    {renderOpenTopicAction?.(entry.orgRule)}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </section>
      ))}

      {ruleBook.orphanedUnitRules.length > 0 && (
        <section aria-labelledby="rules-orphaned">
          {/* Surfaced rather than hidden: people are still being held to these,
              so they must remain readable even though their AOZ topic is gone. */}
          <h2 id="rules-orphaned" className="mb-3 text-lg font-semibold text-ui-text">
            {t('governance.orphanedTitle')}
          </h2>
          <Card>
            <p className="mb-3 text-sm text-ui-muted">{orgText(t, 'governance.orphanedHint')}</p>
            <ul className="space-y-3">
              {ruleBook.orphanedUnitRules.map((rule) => (
                <li key={rule.id}>
                  <p className="text-sm font-medium text-ui-text">{rule.title}</p>
                  <p className="mt-1 text-sm leading-6 text-ui-muted">{rule.body}</p>
                  {renderRuleActions?.(rule)}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {ruleBook.sections.length === 0 && (
        <Card>
          <p className="text-sm text-ui-muted">{orgText(t, 'governance.noRules')}</p>
        </Card>
      )}
    </div>
  )
}

function UnreadMarker({ text }: { text: string }) {
  return <p className="mt-2 text-sm font-medium text-status-warning-text">{text}</p>
}
