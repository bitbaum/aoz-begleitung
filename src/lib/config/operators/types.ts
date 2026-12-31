/**
 * What an operator is.
 *
 * Selling or handing over this product means writing ONE file of this shape and
 * setting `NEXT_PUBLIC_BRAND` to its id. Nothing else is edited:
 * `operator-preset.test.ts` counts the words that would have to be, and the
 * count is zero.
 */
import type { ModuleId } from '../modules'
import type { ProgrammeId } from '../programme-ids'
import type { RegionId } from '../regions'

/** The kinds of work every organisation has. @see config/desks.ts */
export type Desk =
  'BETREUUNG' | 'SOZIALARBEIT' | 'JOBCOACH' | 'FREIWILLIGENARBEIT' | 'LIEGENSCHAFTEN'

/**
 * One kind of work: what it is called, and who does it. Either somebody has it
 * as their job, with a title, or another role covers it.
 */
export type DeskAssignment = { work: string } & ({ title: string } | { coveredBy: Desk })

export interface OperatorContact {
  /** The organisation's own emergency line, beside the region's police and ambulance. */
  emergencyPhone: string
  /** Repairs and damage. */
  maintenancePhone: string
  maintenanceEmail: string
  /** The office hours of that line, as windows the portal phrases per language. */
  officeHourWindows: readonly [string, string]
}

/**
 * Surfaces that differ between an AOZ Standort and a private WG.
 * Each flag hides or shows a real control — never a dormant switch.
 */
export interface BrandFeatures {
  /** Shared-expense split and settle-up. WG yes; AOZ pays the rent. */
  householdMoney: boolean
  /** House votes on UNIT_DECIDES topics. AOZ residents acknowledge, they don't legislate. */
  householdVotes: boolean
  /** Pin chores / expenses / apartment on the portal tab bar. */
  householdPrimaryNav: boolean
  /** Open matching in compact Top-3 mode. */
  matchingFastDefault: boolean
  /**
   * The pilot evaluation instrument: the Mission-KPI block on /analytics and
   * the Pilot-Baseline fieldset on /settings that feeds it.
   *
   * ON for AOZ, because there IS a pilot and it is judged on these numbers —
   * incidents/month, conflict relocations, mediation hours, placement time,
   * each against a manually measured baseline with a reduction target.
   *
   * OFF for WG, and not merely because it is noise. A real shared flat has no
   * baseline month, no Auftraggeber to report to, and nobody was "placed"
   * there — so the block asks a household of four to enter how many conflicts
   * per month they used to have, then charts their own life against a target
   * of minus 30 percent. Measuring a pilot is a thing you do to a programme,
   * not to the people living in it. The whole surface is unavailable rather
   * than empty: an empty chart reads as a feature that is broken, and the
   * settings form would still write pilot fields nothing renders.
   */
  pilotMeasurement: boolean
  /**
   * Residents may SELL their own second-hand goods on the marketplace, with a
   * small whole-franc price. Services never carry a price either way
   * (@see lib/config/marketplace.ts). ON for both presets; an operator whose
   * setting cannot have any money on the board switches it off and the SELL
   * kind disappears from the form and is refused on write.
   */
  marketplaceSales: boolean
  /**
   * The public blog, roadmap and changelog. They tell how this product was
   * made with its first organisation, by name, so another operator's site has
   * no such pages: the links go, the addresses are 404.
   */
  productStory: boolean
  /**
   * The organisation has not agreed to be shown yet. A stranger at any public
   * page gets the password page of the demo, search engines get nothing, and
   * only sign-in, personal links and the legal pages stay open. Holds while a
   * demo password is set. Off on the day the organisation goes public.
   */
  privateFront: boolean
  /**
   * The website explains each job with pictures (`/arbeit/<role>`). They show
   * one organisation's name and menu, so they are on only where they were taken.
   */
  workPages: boolean
}

/** Everything that makes this product one organisation's. One file each. */
export interface Operator {
  id: string
  features: BrandFeatures
  /**
   * The acronym driving all compound German copy ("AOZ-Regel",
   * "AOZ-Verwaltung"). One token, many strings. Deliberately not accompanied
   * by per-string fields: config nobody reads is config that drifts, and a
   * field you can set with no visible effect is a trap.
   */
  shortName: string
  /**
   * Prefix for NEWLY generated staff login codes. Never applied retroactively —
   * login resolves a code by exact string, so codes issued under a previous
   * brand keep working. A rebrand must not lock anyone out.
   */
  codePrefix: string
  /**
   * Prefix for NEWLY generated CLIENT/resident login codes.
   *
   * This was a lone `RES-` constant outside the brand config, justified as
   * "residents are not the organisation". But the code is the person's whole
   * identity in this product — it is what staff read on a list and what the
   * person types to log in — and `RES-` is neither German nor the word either
   * register actually uses. AOZ staff say Klient*in (`KL-`); a shared flat says
   * Mitbewohner*in (`MB-`). The prefix is vocabulary, and vocabulary is
   * per-brand, so it belongs here with every other word the product says.
   *
   * Retroactive rules are identical to `codePrefix`: new codes only, and every
   * prefix ever issued stays valid — see `ALL_RESIDENT_CODE_PREFIXES`.
   */
  residentCodePrefix: string
  /**
   * What this register calls the person the product serves, singular.
   *
   * The companion to `residentCodePrefix`: same decision, other half. Without
   * it the login page offered "Als Bewohner:in ausprobieren" — a third
   * gendering convention (colon) beside the product's gender star, naming a
   * role ("Bewohner") that the staff side had already stopped using.
   *
   * Swiss German gender star throughout; never the colon or the interpunct.
   */
  clientTerm: string
  /**
   * The same word, plural. German plurals of gender-star forms are not
   * derivable from the singular by rule (Klient*in → Klient*innen, but
   * Mitbewohner*in → Mitbewohner*innen), and inferring one with a conditional
   * on the singular's value is the hardcoding this config exists to remove.
   */
  clientTermPlural: string
  /**
   * Product name in the chrome, login page, page titles, social card and
   * install manifest — the PUBLIC name. For AOZ that is the organisation's
   * own name and nothing more (operator brief, 12 Nov 2026): "AOZ Begleitung" was a
   * product name nobody uses, sitting in every tab and link preview.
   */
  productName: string
  /**
   * What the CLIENT-facing portal calls itself.
   *
   * Hardcoded as "Mein Zuhause" everywhere until now, which is the household
   * register applied to both products. In a shared flat that is simply true.
   * In an AOZ Unterkunft it is a claim the software has no standing to make:
   * a person in temporary accommodation, whose placement staff can change, is
   * not being asked whether it feels like home — they are being told it is.
   * The neutral register says "Mein Bereich": this part of the tool is yours,
   * which is the only promise the product can actually keep.
   *
   * The page metadata already said "Mein Bereich" while the nav said "Mein
   * Zuhause" — two answers to one question, which is what this field ends.
   *
   * @see portalTitleKey for the translated portal, which must resolve per
   * locale rather than per deployment.
   */
  portalName: string
  /**
   * The i18n key naming the portal, chosen per register.
   *
   * The portal is translated into every origin language, so its title cannot
   * come from a German string in the brand config. The brand selects the KEY;
   * the dictionaries hold the words. One decision, expressed once.
   */
  portalTitleKey: 'portal.title' | 'portal.titleHousehold'
  /** The register line under the product name (login page, titles). */
  tagline: string
  /** Meta description — the org brands sell placement, the WG brand doesn't. */
  metaDescription: string
  /**
   * The RULE-ISSUING ORGANIZATION — distinct from the product. The org-rule
   * catalog, the rule hierarchy copy ("AOZ-Regel", "AOZ-Thema") and the org
   * contact info all name this organization, not the product: the WG-branded
   * product still runs under AOZ's rules. Governance copy must use `orgName`,
   * never `shortName`.
   */
  orgName: string
  /** Which pitch the landing page gives: placing people, or sharing a flat. */
  landing: 'placement' | 'household'
  /** What the staff read and write. Clients choose their own language. */
  staffLanguage: 'de' | 'fr' | 'en'
  /**
   * What the team that accompanies people is called, in the staff language.
   * German: a feminine singular («die Betreuung», «die Hausleitung»), the
   * sentences decline it that way. French: what follows «l’équipe». English:
   * what follows "the".
   */
  careTeam: string
  /** The public pages' words in the languages a visitor may choose. */
  abroad: Record<'en' | 'fr', { clients: string; tagline: string }>
  /**
   * What a browser needs before any stylesheet exists: the install manifest,
   * the social card, the mails. The product's own colours are
   * `:root[data-brand='<id>']` in globals.css.
   */
  colors: { mark: string; action: string; canvas: string }
  modules: Record<ModuleId, boolean>
  /**
   * Who does which work. The team that accompanies people (`careTeam`) always
   * exists; each other kind of work is a job of its own or covered by another.
   */
  desks: Record<Exclude<Desk, 'BETREUUNG'>, DeskAssignment>
  /** Where it works: local offers and the canton's rules. @see config/regions */
  region: RegionId
  /** The programmes a listing can belong to here, in the order of the form. */
  programmes: readonly ProgrammeId[]
  /** The organisation's own page about occupation programmes, if it has one. */
  programmePage?: string
  contact: OperatorContact
  /**
   * House rules this organisation signed with its residents in its own words,
   * by the key of the rule they replace. @see config/house-rules.ts
   */
  houseRules?: Readonly<Record<string, { title?: string; body: string }>>
}
