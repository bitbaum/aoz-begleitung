/**
 * The first-run tour on the portal home (PRODUCT-STRATEGY §3.14, B14).
 *
 * Icons and short sentences, 4–6 steps, in the reader's language through the
 * `tour.*` dictionary keys. Each step points at a real place, so the tour is
 * also a menu: reading it, a person can go straight there.
 *
 * Domain configuration: another operator lists its own most-used pages.
 */

import { isAvailable } from './brand'
import type { MessageKey } from '@/lib/i18n/dictionaries/de'

export interface TourStep {
  id: string
  /** A key of NAV_ICONS in config/navigation.ts. */
  icon: 'message' | 'alert' | 'opportunities' | 'learning' | 'clipboard' | 'help'
  textKey: MessageKey
  href: string
}

const STEPS: readonly TourStep[] = [
  { id: 'messages', icon: 'message', textKey: 'tour.stepMessages', href: '/portal/messages' },
  { id: 'report', icon: 'alert', textKey: 'tour.stepReport', href: '/portal/report' },
  {
    id: 'opportunities',
    icon: 'opportunities',
    textKey: 'tour.stepOpportunities',
    href: '/portal/opportunities',
  },
  { id: 'learning', icon: 'learning', textKey: 'tour.stepLearning', href: '/portal/learning' },
  { id: 'documents', icon: 'clipboard', textKey: 'tour.stepDocuments', href: '/portal/unterlagen' },
  { id: 'help', icon: 'help', textKey: 'tour.stepHelp', href: '/portal/help' },
]

/** The tour never points at a module this operator does not have. */
export const PORTAL_TOUR_STEPS = STEPS.filter((step) => isAvailable(step.href))
