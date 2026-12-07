'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type {
  DecisionMode,
  ProposalStatus,
  ProposalType,
  RuleCategory,
  VoteChoice,
  VoteThreshold,
} from '@/lib/db'
import {
  DECISION_MODE_IS_VOTED,
  PROPOSAL_STATUS_COLORS,
  VOTE_CHOICE_COLORS,
} from '@/lib/config/decisions'
import { TextBox } from '@/components/ui/TextBox'
import { useLocale, useResidentError, useT } from '@/lib/i18n/LocaleProvider'
import {
  decisionModeLabel,
  orgText,
  proposalStatusLabel,
  proposalTypeLabel,
  ruleCategoryLabel,
  thresholdDescription,
  thresholdLabel,
  voteDescription,
  voteLabel,
} from '@/lib/i18n/governance-labels'

interface Tally {
  yes: number
  no: number
  abstain: number
  blocks: number
  castVotes: number
  eligibleVoterCount: number
  explanation: string
}

export interface ProposalView {
  id: string
  title: string
  body: string
  type: ProposalType
  category: RuleCategory
  status: ProposalStatus
  decisionMode: DecisionMode
  threshold: VoteThreshold
  votingEndsAt: string | null
  discussionEndsAt: string | null
  outcomeSummary: string | null
  staffNotes: string | null
  parentRuleTitle: string | null
  isMine: boolean
  myVote: VoteChoice | null
  tally: Tally
}

const VOTE_ORDER: VoteChoice[] = ['YES', 'NO', 'ABSTAIN', 'BLOCK']

export function ProposalList({ proposals }: { proposals: ProposalView[] }) {
  const t = useT()
  if (proposals.length === 0) {
    return (
      <p className="rounded-md bg-ui-subtle p-4 text-sm text-ui-muted">
        {t('governance.nothingToVote')}
      </p>
    )
  }

  return (
    <ul className="space-y-4">
      {proposals.map((proposal) => (
        <li key={proposal.id}>
          <ProposalCard proposal={proposal} />
        </li>
      ))}
    </ul>
  )
}

function ProposalCard({ proposal }: { proposal: ProposalView }) {
  const router = useRouter()
  const t = useT()
  const locale = useLocale()
  const errorText = useResidentError()
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale.intlTag, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
  const [isPending, startTransition] = useTransition()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showVetoReason, setShowVetoReason] = useState(false)

  const isVoting = proposal.status === 'VOTING'

  function castVote(choice: VoteChoice) {
    // A veto has to say why — an unexplained one cannot be mediated, only resented.
    if (choice === 'BLOCK' && reason.trim().length < 5) {
      setShowVetoReason(true)
      setError(t('governance.vetoReasonRequired'))
      return
    }

    setError(null)
    startTransition(async () => {
      const response = await fetch('/api/portal/proposals/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proposalId: proposal.id,
          choice,
          reason: choice === 'BLOCK' ? reason : undefined,
        }),
      })
      const result = await response.json()
      if (result.success) {
        setShowVetoReason(false)
        router.refresh()
      } else {
        setError(errorText(result.error, t('governance.voteFailed')))
      }
    })
  }

  return (
    <article className="card">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-normal text-ui-muted">
            {proposalTypeLabel(t, proposal.type)} · {ruleCategoryLabel(t, proposal.category)}
          </p>
          <h2 className="mt-1 font-semibold text-ui-text">{proposal.title}</h2>
        </div>
        <span className={`badge shrink-0 ${PROPOSAL_STATUS_COLORS[proposal.status]}`}>
          {proposalStatusLabel(t, proposal.status)}
        </span>
      </div>

      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-ui-muted">{proposal.body}</p>

      {proposal.parentRuleTitle && (
        <p className="mt-3 text-sm text-ui-muted">
          {orgText(t, 'governance.parentTopic')}{' '}
          <span className="font-medium text-ui-text">{proposal.parentRuleTitle}</span>
        </p>
      )}

      <p className="mt-3 text-sm text-ui-muted">
        {decisionModeLabel(t, proposal.decisionMode)}
        {DECISION_MODE_IS_VOTED[proposal.decisionMode] && (
          <>
            {' · '}
            {thresholdLabel(t, proposal.threshold)}
            <span className="block text-xs">{thresholdDescription(t, proposal.threshold)}</span>
          </>
        )}
      </p>

      {proposal.status === 'DISCUSSION' && proposal.discussionEndsAt && (
        <p className="mt-3 rounded-md bg-status-info/10 p-3 text-sm text-status-info-text">
          {t('governance.discussionUntil').replace('«0»', formatDate(proposal.discussionEndsAt))}
        </p>
      )}

      {isVoting && (
        <div className="mt-4 border-t border-ui-border pt-4">
          <p className="text-sm text-ui-muted">
            {proposal.votingEndsAt
              ? t('governance.votingUntil').replace('«0»', formatDate(proposal.votingEndsAt))
              : t('governance.proposalStatus.VOTING')}{' '}
            ·{' '}
            {t('governance.votesCast')
              .replace('«0»', String(proposal.tally.castVotes))
              .replace('«1»', String(proposal.tally.eligibleVoterCount))}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {VOTE_ORDER.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => castVote(choice)}
                disabled={isPending}
                aria-pressed={proposal.myVote === choice}
                title={voteDescription(t, choice)}
                className={`min-h-[44px] rounded-md border px-4 text-sm font-medium transition ${
                  proposal.myVote === choice
                    ? `border-transparent ${VOTE_CHOICE_COLORS[choice]}`
                    : 'border-ui-border text-ui-text hover:border-brand-primary'
                }`}
              >
                {voteLabel(t, choice)}
              </button>
            ))}
          </div>

          {(showVetoReason || proposal.myVote === 'BLOCK') && (
            <div className="mt-3">
              <TextBox
                label={t('governance.vetoQuestion')}
                id={`veto-${proposal.id}`}
                value={reason}
                onValueChange={setReason}
                rows={2}
              />
              <p className="mt-1 text-xs text-ui-muted">{voteDescription(t, 'BLOCK')}</p>
            </div>
          )}

          {proposal.myVote && (
            <p className="mt-3 text-sm text-ui-muted">
              {t('governance.yourVote')} <strong>{voteLabel(t, proposal.myVote)}</strong>.{' '}
              {t('governance.yourVoteHint')}
            </p>
          )}
        </div>
      )}

      {/* The same sentence staff see — nobody gets a different account of the result. */}
      {proposal.outcomeSummary && (
        <p className="mt-4 rounded-md bg-ui-subtle p-3 text-sm text-ui-text">
          {proposal.outcomeSummary}
        </p>
      )}

      {proposal.staffNotes && (
        <p className="mt-2 rounded-md border border-ui-border p-3 text-sm text-ui-muted">
          <span className="font-medium text-ui-text">{t('governance.staffAnswer')} </span>
          {proposal.staffNotes}
        </p>
      )}

      {error && (
        <p className="mt-3 text-sm text-status-error-text" role="alert">
          {error}
        </p>
      )}
    </article>
  )
}
