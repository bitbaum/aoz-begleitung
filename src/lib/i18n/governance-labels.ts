/**
 * Translated names for the house-rules and house-decisions enums.
 *
 * The rule book and the vote are the two portal pages where a resident is
 * asked to AGREE to something — and both rendered their chrome from German
 * label maps (`RULE_CATEGORY_LABELS`, `VOTE_CHOICE_LABELS`, …). Someone reading
 * in Farsi was asked to choose between "Dafür", "Dagegen" and "Veto". The
 * config keeps ids, colours and the staff-side German; the reader's words come
 * from here, keyed by the same unions so a new value fails the type-check.
 *
 * What is NOT translated here: the rule texts and proposal texts themselves.
 * Those are content written by the organization or by residents, stored once.
 */

import type {
  DecisionMode,
  ProposalStatus,
  ProposalType,
  RuleCategory,
  RuleDelegation,
  VoteChoice,
  VoteThreshold,
} from '@/lib/db'
import { BRAND } from '@/lib/config/brand'
import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'

const RULE_CATEGORY_KEYS: Record<RuleCategory, MessageKey> = {
  SAFETY: 'governance.category.SAFETY',
  RESPECT: 'governance.category.RESPECT',
  NOISE: 'governance.category.NOISE',
  CLEANLINESS: 'governance.category.CLEANLINESS',
  KITCHEN: 'governance.category.KITCHEN',
  BATHROOM: 'governance.category.BATHROOM',
  GUESTS: 'governance.category.GUESTS',
  SHARED_SPACES: 'governance.category.SHARED_SPACES',
  COSTS: 'governance.category.COSTS',
  COMMUNICATION: 'governance.category.COMMUNICATION',
  OTHER: 'governance.category.OTHER',
}

const DELEGATION_KEYS: Record<RuleDelegation, { label: MessageKey; description: MessageKey }> = {
  FIXED: { label: 'governance.delegation.FIXED', description: 'governance.delegationDesc.FIXED' },
  UNIT_MAY_STRENGTHEN: {
    label: 'governance.delegation.UNIT_MAY_STRENGTHEN',
    description: 'governance.delegationDesc.UNIT_MAY_STRENGTHEN',
  },
  UNIT_DECIDES: {
    label: 'governance.delegation.UNIT_DECIDES',
    description: 'governance.delegationDesc.UNIT_DECIDES',
  },
}

const PROPOSAL_TYPE_KEYS: Record<ProposalType, MessageKey> = {
  ADD_RULE: 'governance.proposalType.ADD_RULE',
  AMEND_RULE: 'governance.proposalType.AMEND_RULE',
  REPEAL_RULE: 'governance.proposalType.REPEAL_RULE',
  HOUSE_DECISION: 'governance.proposalType.HOUSE_DECISION',
}

const PROPOSAL_STATUS_KEYS: Record<ProposalStatus, MessageKey> = {
  DISCUSSION: 'governance.proposalStatus.DISCUSSION',
  VOTING: 'governance.proposalStatus.VOTING',
  NEEDS_STAFF_CONFIRMATION: 'governance.proposalStatus.NEEDS_STAFF_CONFIRMATION',
  ACCEPTED: 'governance.proposalStatus.ACCEPTED',
  REJECTED: 'governance.proposalStatus.REJECTED',
  WITHDRAWN: 'governance.proposalStatus.WITHDRAWN',
  VETOED: 'governance.proposalStatus.VETOED',
  EXPIRED: 'governance.proposalStatus.EXPIRED',
}

const DECISION_MODE_KEYS: Record<DecisionMode, { label: MessageKey; description: MessageKey }> = {
  RESIDENT_BINDING: {
    label: 'governance.mode.RESIDENT_BINDING',
    description: 'governance.modeDesc.RESIDENT_BINDING',
  },
  RESIDENT_ADVISORY: {
    label: 'governance.mode.RESIDENT_ADVISORY',
    description: 'governance.modeDesc.RESIDENT_ADVISORY',
  },
  STAFF_ONLY: {
    label: 'governance.mode.STAFF_ONLY',
    description: 'governance.modeDesc.STAFF_ONLY',
  },
}

const THRESHOLD_KEYS: Record<VoteThreshold, { label: MessageKey; description: MessageKey }> = {
  CONSENSUS: {
    label: 'governance.threshold.CONSENSUS',
    description: 'governance.thresholdDesc.CONSENSUS',
  },
  SUPERMAJORITY: {
    label: 'governance.threshold.SUPERMAJORITY',
    description: 'governance.thresholdDesc.SUPERMAJORITY',
  },
  SIMPLE_MAJORITY: {
    label: 'governance.threshold.SIMPLE_MAJORITY',
    description: 'governance.thresholdDesc.SIMPLE_MAJORITY',
  },
}

const VOTE_KEYS: Record<VoteChoice, { label: MessageKey; description: MessageKey }> = {
  YES: { label: 'governance.vote.YES', description: 'governance.voteDesc.YES' },
  NO: { label: 'governance.vote.NO', description: 'governance.voteDesc.NO' },
  ABSTAIN: { label: 'governance.vote.ABSTAIN', description: 'governance.voteDesc.ABSTAIN' },
  BLOCK: { label: 'governance.vote.BLOCK', description: 'governance.voteDesc.BLOCK' },
}

/** Several strings name the organization; the dictionary holds «0» for it. */
function withOrg(text: string): string {
  return text.replace('«0»', BRAND.orgName)
}

export function ruleCategoryLabel(t: Translator, category: RuleCategory): string {
  return t(RULE_CATEGORY_KEYS[category])
}

export function delegationLabel(t: Translator, delegation: RuleDelegation): string {
  return t(DELEGATION_KEYS[delegation].label)
}

export function delegationDescription(t: Translator, delegation: RuleDelegation): string {
  return withOrg(t(DELEGATION_KEYS[delegation].description))
}

export function proposalTypeLabel(t: Translator, type: ProposalType): string {
  return t(PROPOSAL_TYPE_KEYS[type])
}

export function proposalStatusLabel(t: Translator, status: ProposalStatus): string {
  return t(PROPOSAL_STATUS_KEYS[status])
}

export function decisionModeLabel(t: Translator, mode: DecisionMode): string {
  return t(DECISION_MODE_KEYS[mode].label)
}

export function decisionModeDescription(t: Translator, mode: DecisionMode): string {
  return withOrg(t(DECISION_MODE_KEYS[mode].description))
}

export function thresholdLabel(t: Translator, threshold: VoteThreshold): string {
  return t(THRESHOLD_KEYS[threshold].label)
}

export function thresholdDescription(t: Translator, threshold: VoteThreshold): string {
  return t(THRESHOLD_KEYS[threshold].description)
}

export function voteLabel(t: Translator, choice: VoteChoice): string {
  return t(VOTE_KEYS[choice].label)
}

export function voteDescription(t: Translator, choice: VoteChoice): string {
  return t(VOTE_KEYS[choice].description)
}

/** For strings with the organization's name in them («0»). */
export function orgText(t: Translator, key: MessageKey): string {
  return withOrg(t(key))
}
