'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { RuleCategory, RuleDelegation, ProposalType } from '@/lib/db'
import { CATEGORY_DECISION_MODE } from '@/lib/config/decisions'
import { TextBox } from '@/components/ui/TextBox'
import { useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import {
  decisionModeDescription,
  proposalTypeLabel,
  ruleCategoryLabel,
} from '@/lib/i18n/governance-labels'

interface OpenTopic {
  id: string
  title: string
  category: RuleCategory
  delegation: RuleDelegation
}

interface HouseRuleOption {
  id: string
  title: string
  category: RuleCategory
}

/**
 * Propose something to the house.
 *
 * The form is built from the topics this house may actually decide, rather than
 * offering a free-text field and rejecting the result afterwards. Choosing the
 * topic first also answers the question residents ask before anything else —
 * "what can we even change here?" — which a flat list of rules cannot.
 */
export function NewProposalForm({
  openTopics,
  existingHouseRules,
}: {
  openTopics: OpenTopic[]
  existingHouseRules: HouseRuleOption[]
}) {
  const router = useRouter()
  const t = useT()
  const errorText = useResidentError()
  const [isPending, startTransition] = useTransition()
  const [isOpen, setIsOpen] = useState(false)
  const [type, setType] = useState<ProposalType>('ADD_RULE')
  const [parentOrgRuleId, setParentOrgRuleId] = useState('')
  const [targetRuleId, setTargetRuleId] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)

  const selectedTopic = openTopics.find((topic) => topic.id === parentOrgRuleId)
  const selectedRule = existingHouseRules.find((r) => r.id === targetRuleId)
  const category: RuleCategory =
    type === 'ADD_RULE' ? (selectedTopic?.category ?? 'OTHER') : (selectedRule?.category ?? 'OTHER')

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    startTransition(async () => {
      const response = await fetch('/api/portal/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          title,
          body,
          category,
          parentOrgRuleId: type === 'ADD_RULE' ? parentOrgRuleId : undefined,
          targetRuleId: type === 'ADD_RULE' ? undefined : targetRuleId || undefined,
        }),
      })
      const result = await response.json()

      if (result.success) {
        setTitle('')
        setBody('')
        setIsOpen(false)
        router.refresh()
      } else {
        setError(errorText(result.error, t('governance.proposeFailed')))
      }
    })
  }

  if (!isOpen) {
    return (
      <button type="button" onClick={() => setIsOpen(true)} className="btn-primary min-h-[44px]">
        {t('governance.proposeOpen')}
      </button>
    )
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="font-semibold text-ui-text">{t('governance.proposeTitle')}</h2>

      <div>
        <label htmlFor="proposal-type" className="label">
          {t('governance.proposeWhat')}
        </label>
        <select
          id="proposal-type"
          value={type}
          onChange={(event) => setType(event.target.value as ProposalType)}
          className="input w-full"
        >
          {(['ADD_RULE', 'AMEND_RULE', 'REPEAL_RULE', 'HOUSE_DECISION'] as const).map((option) => (
            <option key={option} value={option}>
              {proposalTypeLabel(t, option)}
            </option>
          ))}
        </select>
      </div>

      {type === 'ADD_RULE' && (
        <div>
          <label htmlFor="proposal-topic" className="label">
            {t('governance.proposeTopic')}
          </label>
          <select
            id="proposal-topic"
            value={parentOrgRuleId}
            onChange={(event) => setParentOrgRuleId(event.target.value)}
            required
            className="input w-full"
          >
            <option value="">{t('governance.pleaseChoose')}</option>
            {openTopics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {ruleCategoryLabel(t, topic.category)} — {topic.title}
              </option>
            ))}
          </select>
          {openTopics.length === 0 && (
            <p className="mt-1 text-sm text-ui-muted">{t('governance.noOpenTopics')}</p>
          )}
        </div>
      )}

      {(type === 'AMEND_RULE' || type === 'REPEAL_RULE') && (
        <div>
          <label htmlFor="proposal-target" className="label">
            {t('governance.proposeWhichRule')}
          </label>
          <select
            id="proposal-target"
            value={targetRuleId}
            onChange={(event) => setTargetRuleId(event.target.value)}
            required
            className="input w-full"
          >
            <option value="">{t('governance.pleaseChoose')}</option>
            {existingHouseRules.map((rule) => (
              <option key={rule.id} value={rule.id}>
                {rule.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Tell people up front who decides this. Discovering after a week of
          voting that the topic was never votable destroys participation. */}
      <p className="rounded-md bg-ui-subtle p-3 text-sm text-ui-muted">
        {decisionModeDescription(t, CATEGORY_DECISION_MODE[category])}
      </p>

      <div>
        <label htmlFor="proposal-title" className="label">
          {t('governance.proposeTitleLabel')}
        </label>
        <input
          id="proposal-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          minLength={3}
          maxLength={120}
          className="input w-full"
          placeholder={t('governance.proposeTitlePlaceholder')}
        />
      </div>

      <div>
        <TextBox
          label={t('governance.proposeBody')}
          id="proposal-body"
          value={body}
          onValueChange={setBody}
          required
          inputProps={{ minLength: 10 }}
          maxLength={2000}
          rows={4}
          placeholder={t('governance.proposeBodyPlaceholder')}
        />
      </div>

      {error && (
        <p className="text-sm text-status-error-text" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={isPending} className="btn-primary min-h-[44px]">
          {isPending ? t('governance.proposeSubmitting') : t('governance.proposeSubmit')}
        </button>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="btn-secondary min-h-[44px]"
        >
          {t('action.cancel')}
        </button>
      </div>
    </form>
  )
}
