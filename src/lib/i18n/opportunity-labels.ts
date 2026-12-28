/**
 * Translated names for the opportunity enums.
 *
 * The staff side reads the German labels straight out of
 * `lib/config/opportunities.ts` and that is right — the staff side has
 * one language per installation, by
 * decision. The portal is not: the three things a resident needs from this
 * page are what kind of work it is, whether a permit stands between them and
 * it, and where their own application stands. Leaving those in German would
 * translate the page around the only parts that carry the information.
 *
 * The maps are keyed by the config's own id unions, so adding a stage or a
 * permit state fails to compile here until it has a key — the same parity the
 * German labels get from being declared in the config itself.
 */

import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'
import {
  permitStatementId,
  type ApplicationStageId,
  type OpportunityKindId,
  type PermitRequirementId,
  type PermitStatementId,
} from '@/lib/config/opportunities'
import type {
  OpenBoardEmpty,
  ResidentContactHint,
  ResidentNextStep,
} from '@/lib/opportunities/pipeline'
import type { TaskMixTaskId, TaskShareId } from '@/lib/config/task-mix'
import type { ProgrammeId } from '@/lib/config/programmes'
import type { ClientPermitLetter, EligibilityLabelId } from '@/lib/config/work-permits'
import type { TrialContinueAnswer, TrialMatchAnswer } from '@/lib/opportunities/trial'
import type { FoundInputProblem } from '@/lib/opportunities/found'

const KIND_KEYS: Record<OpportunityKindId, MessageKey> = {
  VOLUNTEERING: 'opportunities.kindVolunteering',
  COMMUNITY_SERVICE: 'opportunities.kindCommunity',
  EMPLOYMENT: 'opportunities.kindEmployment',
  INTERNSHIP: 'opportunities.kindInternship',
  APPRENTICESHIP: 'opportunities.kindApprenticeship',
  OCCUPATION_PROGRAMME: 'opportunities.kindOccupationProgramme',
}

const PERMIT_KEYS: Record<PermitRequirementId, MessageKey> = {
  NONE: 'opportunities.permitNone',
  EMPLOYER_NOTIFIES: 'opportunities.permitNotifies',
  PERMIT_REQUIRED: 'opportunities.permitRequired',
}

const STAGE_KEYS: Record<ApplicationStageId, MessageKey> = {
  INTERESTED: 'opportunities.stageInterested',
  APPLIED: 'opportunities.stageApplied',
  INTERVIEW: 'opportunities.stageInterview',
  ACCEPTED: 'opportunities.stageAccepted',
  STARTED: 'opportunities.stageStarted',
  ENDED: 'opportunities.stageEnded',
  DECLINED: 'opportunities.stageDeclined',
}

const TASK_KEYS: Record<TaskMixTaskId, MessageKey> = {
  COMPANIONSHIP: 'opportunities.taskMixCompanionship',
  PERSONAL_CARE: 'opportunities.taskMixPersonalCare',
  FOOD_SERVICE: 'opportunities.taskMixFoodService',
  KITCHEN: 'opportunities.taskMixKitchen',
  CLEANING: 'opportunities.taskMixCleaning',
  CUSTOMER_CONTACT: 'opportunities.taskMixCustomerContact',
  OFFICE: 'opportunities.taskMixOffice',
  IT: 'opportunities.taskMixIt',
  MANUAL_WORK: 'opportunities.taskMixManualWork',
  OUTDOOR: 'opportunities.taskMixOutdoor',
}

const SHARE_KEYS: Record<TaskShareId, MessageKey> = {
  MAIN: 'opportunities.taskMixShareMain',
  ALSO: 'opportunities.taskMixShareAlso',
  NOT_INCLUDED: 'opportunities.taskMixShareNotIncluded',
}

/** A task in the reader's language. @see lib/config/task-mix.ts */
export function taskMixTaskLabel(t: Translator, task: TaskMixTaskId): string {
  return t(TASK_KEYS[task])
}

/** How much of the shift a task takes, in the reader's language. */
export function taskMixShareLabel(t: Translator, share: TaskShareId): string {
  return t(SHARE_KEYS[share])
}

export function opportunityKindLabel(t: Translator, kind: OpportunityKindId): string {
  return t(KIND_KEYS[kind])
}

export function permitRequirementLabel(t: Translator, permit: PermitRequirementId): string {
  return t(PERMIT_KEYS[permit])
}

const PERMIT_STATEMENT_KEYS: Record<PermitStatementId, MessageKey> = {
  ...PERMIT_KEYS,
  UNSTATED: 'opportunities.permitUnstated',
}

/**
 * What the listing says about authorisation, read with its kind — the portal
 * twin of `permitStatement`. Render THIS, never `permitRequirementLabel` on a
 * listing: a work listing at the `NONE` default must not tell a resident
 * "Keine Bewilligung nötig".
 */
export function permitStatementLabel(t: Translator, kind: string, permit: string): string {
  return t(PERMIT_STATEMENT_KEYS[permitStatementId(kind, permit)])
}

export function applicationStageLabel(t: Translator, stage: ApplicationStageId): string {
  return t(STAGE_KEYS[stage])
}

/**
 * What the client's own thread says happens now — one sentence per
 * `ResidentNextStep`, keyed by the union so a new state fails to compile here.
 * A place that is yours but has no stated start date must not say «Unten
 * steht, wo und ab wann»: there is nothing below about «wann».
 */
const NEXT_STEP_KEYS: Record<ResidentNextStep, MessageKey> = {
  PROPOSED_TO_YOU: 'opportunities.nextProposed',
  WAITING_ON_STAFF: 'opportunities.nextWaiting',
  YOURS_TO_ATTEND: 'opportunities.nextAttend',
  UNDER_WAY: 'opportunities.nextUnderWay',
  FINISHED: 'opportunities.nextFinished',
  NOT_THIS_TIME: 'opportunities.nextDeclined',
  YOU_DECLINED: 'opportunities.nextYouDeclined',
  YOU_WITHDREW: 'opportunities.okWithdrawn',
  PLACE_GONE: 'opportunities.nextGone',
}

export function residentNextStepKey(step: ResidentNextStep, hasStartDate: boolean): MessageKey {
  if (step === 'YOURS_TO_ATTEND' && !hasStartDate) return 'opportunities.nextAttendUndated'
  return NEXT_STEP_KEYS[step]
}

const CONTACT_HINT_KEYS: Record<ResidentContactHint, MessageKey> = {
  BEFORE_START: 'opportunities.contactHint',
  DURING: 'opportunities.contactHintDuring',
  REFERENCE: 'opportunities.contactHintReference',
}

export function residentContactHintKey(hint: ResidentContactHint): MessageKey {
  return CONTACT_HINT_KEYS[hint]
}

const OPEN_EMPTY_KEYS: Record<OpenBoardEmpty, MessageKey> = {
  NONE_PUBLISHED: 'opportunities.openEmpty',
  ALL_YOURS: 'opportunities.openAllYours',
}

export function openBoardEmptyKey(state: OpenBoardEmpty): MessageKey {
  return OPEN_EMPTY_KEYS[state]
}

/* ── S1 board ── programmes, permit letters, eligibility labels, check-in. */

const PROGRAMME_KEYS: Record<ProgrammeId, MessageKey> = {
  GEP: 'board.programmeGep',
  POTENZIALABKLAERUNG: 'board.programmePotenzial',
  GASTROKURS: 'board.programmeGastro',
  BROCKITO: 'board.programmeBrockito',
  ZUERI_ROLLT: 'board.programmeZueriRollt',
  VELOPLUS_ACADEMY: 'board.programmeVeloplus',
  HANDWERKSTATT: 'board.programmeHandwerkstatt',
  PFLEGEKURS_SRK: 'board.programmePflegekurs',
  REINIGUNGSKURS: 'board.programmeReinigung',
  IAZH: 'board.programmeIazh',
  OTHER: 'board.programmeOther',
}

export function programmeLabel(t: Translator, programme: ProgrammeId): string {
  return t(PROGRAMME_KEYS[programme])
}

const PERMIT_LETTER_KEYS: Record<ClientPermitLetter, MessageKey> = {
  N: 'board.permitLetterN',
  F: 'board.permitLetterF',
  B: 'board.permitLetterB',
  S: 'board.permitLetterS',
  C: 'board.permitLetterC',
}

export function permitLetterLabel(t: Translator, letter: ClientPermitLetter): string {
  return t(PERMIT_LETTER_KEYS[letter])
}

/**
 * The sentence each eligibility label reads as. Hand-translated per locale,
 * never machine-translated — it is about work permits, the same rule as the
 * permit sentence on a listing. Always rendered with `board.checkFirst`.
 */
const ELIGIBILITY_KEYS: Record<EligibilityLabelId, MessageKey> = {
  NO_RESTRICTION: 'board.eligNoRestriction',
  NOTIFICATION: 'board.eligNotification',
  LISTING_SAYS_PERMIT: 'board.eligListingSaysPermit',
  PERMIT_POSSIBLE: 'board.eligPermitPossible',
  N_APPRENTICESHIP: 'board.eligNApprenticeship',
  N_INTERNSHIP: 'board.eligNInternship',
  N_VOLUNTEERING: 'board.eligNVolunteering',
  NO_PERMIT: 'board.eligNoPermit',
  USUALLY_NOT_POSSIBLE: 'board.eligUsuallyNotPossible',
  CHECK_FIRST: 'board.eligCheckFirst',
}

export function eligibilityKey(label: EligibilityLabelId): MessageKey {
  return ELIGIBILITY_KEYS[label]
}

export function eligibilityText(t: Translator, label: EligibilityLabelId): string {
  return t(ELIGIBILITY_KEYS[label])
}

const MATCH_KEYS: Record<TrialMatchAnswer, MessageKey> = {
  YES: 'board.checkInMatchYes',
  PARTLY: 'board.checkInMatchPartly',
  NO: 'board.checkInMatchNo',
}

export function trialMatchLabel(t: Translator, answer: TrialMatchAnswer): string {
  return t(MATCH_KEYS[answer])
}

const CONTINUE_KEYS: Record<TrialContinueAnswer, MessageKey> = {
  YES: 'board.checkInContinueYes',
  NO: 'board.checkInContinueNo',
  UNSURE: 'board.checkInContinueUnsure',
}

export function trialContinueLabel(t: Translator, answer: TrialContinueAnswer): string {
  return t(CONTINUE_KEYS[answer])
}

const FOUND_PROBLEM_KEYS: Record<FoundInputProblem, MessageKey> = {
  EMPTY: 'board.foundErrorEmpty',
  BAD_URL: 'board.foundErrorBadUrl',
  TOO_LONG: 'board.foundErrorTooLong',
  PHOTO_TOO_LARGE: 'board.foundErrorPhotoTooLarge',
  PHOTO_TYPE: 'board.foundErrorPhotoType',
}

export function foundProblemKey(problem: FoundInputProblem): MessageKey {
  return FOUND_PROBLEM_KEYS[problem]
}
