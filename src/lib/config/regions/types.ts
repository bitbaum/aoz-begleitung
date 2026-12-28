/**
 * What is true of a PLACE, whoever works there.
 *
 * Two organisations in one canton share these facts; one organisation in two
 * cantons does not. So they are neither in the code that shows them nor in
 * the organisation's own file: an operator only names its region.
 *
 * Every fact here was read at its source. A region nobody has checked says so
 * (`permitRulesChecked: false`), and the product then tells the reader to ask
 * their team instead of guessing.
 */
import type { MessageKey } from '@/lib/i18n'

export interface FreizeitSource {
  id: string
  name: string
  url: string
  /** What the reader finds there, for the card's icon and the staff list. */
  topic: 'agenda' | 'culture' | 'sport' | 'learning' | 'youth' | 'meet'
  /** Staff-only, German: what the feed check found. */
  feed: string
}

export interface PermitSource {
  id: string
  href: string
  labelKey: MessageKey
}

export interface Region {
  /** Where free time is listed. Empty: the portal shows only the discount card. */
  freeTime: readonly FreizeitSource[]
  /** The card that makes culture, sport and courses affordable. */
  discountCard: { name: string; url: string; feed: string }
  /**
   * Did somebody read the canton's rules on work with permit N and on unpaid
   * work? Only then does the board say what usually applies; the federal
   * notification procedure for B, F and S holds everywhere.
   */
  permitRulesChecked: boolean
  /** The official pages behind those rules. */
  permitSources: readonly PermitSource[]
}
