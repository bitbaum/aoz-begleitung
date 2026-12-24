/**
 * Translated names for the S4 configuration ids — directory kinds, tandem
 * offers and times, Freizeit cost filters.
 *
 * Keyed by the config's own id unions, so a new kind fails to compile here
 * until it has a key in the dictionaries. Same rule as activity-labels.ts.
 */

import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'
import { isDirectoryKind, type DirectoryKindId } from '@/lib/config/directory'
import type { TandemOfferId, TandemSlotId } from '@/lib/config/tandem'
import type { FreizeitCostFilter } from '@/lib/activities/freizeit'

const KIND_KEYS: Record<DirectoryKindId, MessageKey> = {
  CITY_OFFICE: 'directory.kindCityOffice',
  CANTON_OFFICE: 'directory.kindCantonOffice',
  PARTNER_ORGANISATION: 'directory.kindPartner',
  EMPLOYER: 'directory.kindEmployer',
  DOCTOR: 'directory.kindDoctor',
  DENTIST: 'directory.kindDentist',
  THERAPIST: 'directory.kindTherapist',
  PHARMACY: 'directory.kindPharmacy',
  INSURER: 'directory.kindInsurer',
  INTERPRETER: 'directory.kindInterpreter',
  SCHOOL: 'directory.kindSchool',
  LEGAL_AID: 'directory.kindLegalAid',
  OTHER: 'directory.kindOther',
}

export function directoryKindLabel(t: Translator, kind: string): string {
  return isDirectoryKind(kind) ? t(KIND_KEYS[kind]) : kind
}

const OFFER_KEYS: Record<TandemOfferId, MessageKey> = {
  CONVERSATION: 'tandem.offerConversation',
  HOMEWORK: 'tandem.offerHomework',
  CV_APPLICATIONS: 'tandem.offerCv',
  COMPUTER: 'tandem.offerComputer',
  TRADE: 'tandem.offerTrade',
  SPORT: 'tandem.offerSport',
  GETTING_AROUND: 'tandem.offerGettingAround',
  PAPERWORK: 'tandem.offerPaperwork',
  FLAT_SEARCH: 'tandem.offerFlatSearch',
  LEISURE: 'tandem.offerLeisure',
}

const IDEA_KEYS: Record<TandemOfferId, MessageKey> = {
  CONVERSATION: 'tandem.ideaConversation',
  HOMEWORK: 'tandem.ideaHomework',
  CV_APPLICATIONS: 'tandem.ideaCv',
  COMPUTER: 'tandem.ideaComputer',
  TRADE: 'tandem.ideaTrade',
  SPORT: 'tandem.ideaSport',
  GETTING_AROUND: 'tandem.ideaGettingAround',
  PAPERWORK: 'tandem.ideaPaperwork',
  FLAT_SEARCH: 'tandem.ideaFlatSearch',
  LEISURE: 'tandem.ideaLeisure',
}

/** One thing a pair could do together, for something they want to work on. */
export function tandemIdea(t: Translator, offer: string): string | null {
  return offer in IDEA_KEYS ? t(IDEA_KEYS[offer as TandemOfferId]) : null
}

export function tandemOfferLabel(t: Translator, offer: string): string {
  return offer in OFFER_KEYS ? t(OFFER_KEYS[offer as TandemOfferId]) : offer
}

const SLOT_KEYS: Record<TandemSlotId, MessageKey> = {
  WEEKDAY_DAYTIME: 'tandem.slotWeekdayDaytime',
  WEEKDAY_EVENING: 'tandem.slotWeekdayEvening',
  WEEKEND: 'tandem.slotWeekend',
}

export function tandemSlotLabel(t: Translator, slot: string): string {
  return slot in SLOT_KEYS ? t(SLOT_KEYS[slot as TandemSlotId]) : slot
}

const COST_FILTER_KEYS: Record<FreizeitCostFilter, MessageKey> = {
  FREE: 'activities.filterFree',
  UNDER_10: 'activities.filterUnder10',
  DISCOUNT_CARD: 'activities.filterDiscountCard',
}

export function freizeitCostFilterLabel(t: Translator, cost: FreizeitCostFilter): string {
  return t(COST_FILTER_KEYS[cost])
}
