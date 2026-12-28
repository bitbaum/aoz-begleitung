/**
 * What a resident reads when the server says no.
 *
 * API routes and server actions answer in German — `ERROR_MESSAGES` is the
 * staff product's vocabulary, and the same routes serve both. The portal used
 * to render that text straight through (`body.error || t('error.generic')`),
 * so a resident reading in Arabic who mistyped an amount was told "Ungültige
 * Eingabe". The generic fallback was translated; the specific message, the one
 * that actually says what went wrong, never was.
 *
 * The fix sits on the reading side rather than in every route: the routes keep
 * one vocabulary, and this maps the messages a resident can meet onto keys.
 * Anything unmapped falls back to the translated generic message — except in
 * German, where the server's own sentence is already the reader's language and
 * is more specific than "something went wrong".
 *
 * Mapping by the German string (rather than adding codes to every route) is
 * deliberate: it is keyed on the SSOT constants, so a reworded message still
 * maps, and a message nobody mapped degrades to a translated generic line, not
 * to German.
 */

import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { CLIENT_FACT_LABELS } from '@/lib/constants/labels/client-facts'
import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'
import type { LocaleId } from './locales'

const KNOWN: ReadonlyArray<readonly [string, MessageKey]> = [
  [ERROR_MESSAGES.NOT_AUTHENTICATED, 'error.signedOut'],
  [CLIENT_FACT_LABELS.errors.signedOut, 'error.signedOut'],

  [ERROR_MESSAGES.INVALID_INPUT, 'error.invalidInput'],
  [ERROR_MESSAGES.INVALID_INPUT_DATA, 'error.invalidInput'],
  [ERROR_MESSAGES.INVALID_REQUEST, 'error.invalidInput'],
  [ERROR_MESSAGES.INVALID_RATING, 'error.invalidInput'],
  [CLIENT_FACT_LABELS.errors.checkFields, 'error.checkFields'],

  [ERROR_MESSAGES.SAVE_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.SAVE_FAILED, 'error.saveFailed'],
  [ERROR_MESSAGES.PREFERENCES_SAVE_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.REPORT_SAVE_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.VOTE_SAVE_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.CHECKIN_SAVE_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.TASK_CREATE_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.TASK_COMPLETE_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.TASK_REQUEST_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.TASK_FLAG_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.TASK_COMPLAINT_ERROR, 'error.saveFailed'],
  [ERROR_MESSAGES.TRANSFER_REQUEST_CREATE_ERROR, 'error.saveFailed'],
  [CLIENT_FACT_LABELS.errors.saveFailed, 'error.saveFailed'],

  [ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS, 'error.notAllowed'],
  [CLIENT_FACT_LABELS.errors.notYours, 'error.notAllowed'],
  [CLIENT_FACT_LABELS.errors.notYourClient, 'error.notAllowed'],

  [ERROR_MESSAGES.TASK_NOT_FOUND, 'error.notFound'],
  [ERROR_MESSAGES.RULE_NOT_FOUND, 'error.notFound'],
  [ERROR_MESSAGES.RESIDENT_NOT_FOUND, 'error.notFound'],
  [CLIENT_FACT_LABELS.errors.gone, 'error.notFound'],

  [ERROR_MESSAGES.TASK_ALREADY_COMPLETED, 'error.taskAlreadyDone'],
  [ERROR_MESSAGES.NO_ACTIVE_PLACEMENT, 'error.noPlacement'],
  [ERROR_MESSAGES.TRANSFER_REQUEST_NO_PLACEMENT, 'error.noPlacement'],
  [ERROR_MESSAGES.TRANSFER_REQUEST_ALREADY_PENDING, 'error.transferPending'],
  [ERROR_MESSAGES.PHOTO_TOO_LARGE, 'error.photoTooLarge'],
  [ERROR_MESSAGES.PHOTO_TYPE_INVALID, 'error.photoType'],
  [ERROR_MESSAGES.SETTLEMENT_SELF, 'error.settlementSelf'],
  [ERROR_MESSAGES.EXPENSE_MEMBER_INVALID, 'error.expenseMember'],
  [ERROR_MESSAGES.PROPOSAL_ALREADY_DECIDED, 'error.proposalDecided'],
]

const KEY_BY_MESSAGE = new Map<string, MessageKey>(KNOWN)

/**
 * The server's error, in the reader's language.
 *
 * @param fallback what to say when there is no message or it is unmapped —
 *   usually `t('error.generic')`, sometimes a surface-specific line.
 */
export function residentErrorText(
  t: Translator,
  locale: LocaleId,
  serverMessage: string | null | undefined,
  fallback: string = t('error.generic'),
): string {
  if (!serverMessage) return fallback
  const key = KEY_BY_MESSAGE.get(serverMessage)
  if (key) return t(key)
  return locale === STAFF_LANGUAGE ? serverMessage : fallback
}

/** Field-level messages (zod, German) — same rule, one line per field. */
export function residentFieldErrors(
  t: Translator,
  locale: LocaleId,
  messages: string[] | undefined,
): string[] | undefined {
  if (!messages || messages.length === 0) return messages
  return locale === STAFF_LANGUAGE ? messages : [t('error.checkField')]
}
