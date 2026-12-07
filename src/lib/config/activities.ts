import { Activity, BookOpen, HeartHandshake, Languages, Laptop, Palette, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export const ACTIVITY_CATEGORY_VALUES = [
  'SPORT',
  'LANGUAGE',
  'CULTURE',
  'COMMUNITY',
  'FAMILY',
  'SUPPORT',
  'DIGITAL',
] as const
/**
 * S4 Freizeit: FREE / UNDER_10 / DISCOUNT_CARD / PAID are the ones staff pick.
 * REDUCED predates them and stays valid for existing rows (enum values are
 * only ever added).
 */
export const ACTIVITY_COST_VALUES = [
  'FREE',
  'UNDER_10',
  'DISCOUNT_CARD',
  'PAID',
  'REDUCED',
] as const
export const ACTIVITY_STATUS_VALUES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const

export type ActivityCategory = (typeof ACTIVITY_CATEGORY_VALUES)[number]
export type ActivityCost = (typeof ACTIVITY_COST_VALUES)[number]
export type ActivityStatus = (typeof ACTIVITY_STATUS_VALUES)[number]

export type ActivityRecord = {
  id: string
  createdAt: Date
  updatedAt: Date
  title: string
  description: string
  category: ActivityCategory
  cost: ActivityCost
  costNote: string | null
  location: string | null
  website: string | null
  phone: string | null
  schedule: string | null
  startsAt: Date | null
  endsAt: Date | null
  status: ActivityStatus
  highlight: boolean
  createdByUserId: string | null
  updatedByUserId: string | null
  town: string | null
  languages: string[]
  discountCards: string[]
  suggestedByResidentId: string | null
}

/**
 * Discount cards an offer may accept. Proper names — not translated.
 * Domain configuration: another city lists its own.
 */
export const DISCOUNT_CARDS = [
  { id: 'KULTURLEGI', name: 'KulturLegi' },
  { id: 'ZUERICH_PASS', name: 'Zürich Pass' },
] as const
export type DiscountCardId = (typeof DISCOUNT_CARDS)[number]['id']

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  SPORT: 'Sport',
  LANGUAGE: 'Sprache',
  CULTURE: 'Kultur',
  COMMUNITY: 'Gemeinschaft',
  FAMILY: 'Familie',
  SUPPORT: 'Unterstützung',
  DIGITAL: 'Digitale Kompetenzen',
}

export const ACTIVITY_CATEGORY_ICONS: Record<ActivityCategory, LucideIcon> = {
  SPORT: Activity,
  LANGUAGE: Languages,
  CULTURE: Palette,
  COMMUNITY: Users,
  FAMILY: HeartHandshake,
  SUPPORT: BookOpen,
  DIGITAL: Laptop,
}

export const ACTIVITY_COST_LABELS: Record<ActivityCost, string> = {
  FREE: 'Kostenlos',
  UNDER_10: 'Unter CHF 10',
  DISCOUNT_CARD: 'Mit Ermässigungskarte',
  PAID: 'Kostenpflichtig',
  REDUCED: 'Vergünstigt',
}

export const ACTIVITY_COST_BADGES: Record<ActivityCost, string> = {
  FREE: 'badge-active',
  UNDER_10: 'badge-active',
  DISCOUNT_CARD: 'badge-pending',
  PAID: 'badge-info',
  REDUCED: 'badge-pending',
}

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = {
  DRAFT: 'Entwurf',
  PUBLISHED: 'Veröffentlicht',
  ARCHIVED: 'Archiviert',
}

export const ACTIVITY_STATUS_BADGES: Record<ActivityStatus, string> = {
  DRAFT: 'badge-pending',
  PUBLISHED: 'badge-active',
  ARCHIVED: 'badge-inactive',
}
