import type { ModuleId } from '@/lib/config/modules'

/**
 * The shape of the landing copy, apart from any one language's words.
 *
 * In its own file because `marketing.ts` imports every language file and every
 * language file needs this interface; declared there it would be a cycle, and
 * a cycle here renders blank sections instead of failing to build.
 */
export interface MarketingPoint {
  /** Key into NAV_ICONS: the page shows the icon the product uses. */
  icon: string
  title: string
  body: string
  /** Said only where the operator has the module. */
  module?: ModuleId
}

export interface MarketingCopy {
  headline: string
  subline: string
  ctaPrimary: string
  ctaNote: string
  /** The button while the site is private: whoever reads this is looking, not signing in. */
  ctaDemo: string

  /** One matter followed from side to side: the shortest way to say what this is. */
  storyTitle: string
  story: readonly { side: 'client' | 'team'; title: string; body: string }[]

  clientsTitle: string
  clientsLead: string
  forClients: MarketingPoint[]

  teamTitle: string
  teamLead: string
  forTeam: MarketingPoint[]

  languagesTitle: string

  ethicsTitle: string
  ethicsBody: string
  /** What the system refuses to record. A promise here, a test in the code. */
  neverTracked: string[]

  /**
   * The full list of areas. Only the frame lives here; the contents are read
   * from the navigation (`config/product-surface.ts`), so they cannot go stale.
   */
  surfaceTitle: string
  /**
   * Why the staff column stays German on a French or English page: the staff
   * interface is German. Empty on the German page.
   */
  surfaceStaffNote: string

  readTitle: string
  blogLink: string
  aiLink: string
}

/**
 * Both registers of one language. `placement` speaks to an organisation that
 * accompanies people; `household` to the people who share a flat. A language
 * is not finished until it has said both.
 */
export interface MarketingRegisters {
  placement: MarketingCopy
  household: MarketingCopy
}
