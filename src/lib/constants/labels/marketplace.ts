/**
 * Marketplace admin labels (German).
 *
 * The words for kinds and categories are NOT written here. They already exist,
 * in the German dictionary, because the resident portal renders exactly the
 * same vocabulary — and two copies of "Verschenken" is two places to add the
 * next one and one place to forget. So this file derives them from the
 * marketplace config, which names the message key for each value.
 *
 * The staff side is German-only by design (@see CLAUDE.md: admins work in
 * German), which is why reading the German dictionary directly is honest here
 * rather than a missing translation.
 */

import { BRAND } from '@/lib/config/brand'
import { createTranslator } from '@/lib/i18n'
import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import {
  MARKETPLACE_KINDS,
  MARKETPLACE_KIND_VALUES,
  MARKETPLACE_CATEGORY_LABEL_KEYS,
  MARKETPLACE_CATEGORY_VALUES,
  MARKETPLACE_NATURE_LABEL_KEYS,
  MARKETPLACE_REACH_LABEL_KEYS,
  MARKETPLACE_REACH_VALUES,
  MARKETPLACE_REPORT_REASONS,
  MARKETPLACE_REPORT_REASON_LABEL_KEYS,
  natureOfKind,
  type MarketplaceNature,
} from '@/lib/config/marketplace'
import type { MarketplacePostKind, MarketplaceReach } from '@/lib/db'

const t = createTranslator(STAFF_LANGUAGE)

const kindLabels = Object.fromEntries(
  MARKETPLACE_KIND_VALUES.map((kind) => [kind, t(MARKETPLACE_KINDS[kind].labelKey)]),
) as Record<MarketplacePostKind, string>

const categoryLabels = Object.fromEntries(
  MARKETPLACE_CATEGORY_VALUES.map((category) => [
    category,
    t(MARKETPLACE_CATEGORY_LABEL_KEYS[category]),
  ]),
) as Record<string, string>

const natureLabels = Object.fromEntries(
  (Object.keys(MARKETPLACE_NATURE_LABEL_KEYS) as MarketplaceNature[]).map((nature) => [
    nature,
    t(MARKETPLACE_NATURE_LABEL_KEYS[nature]),
  ]),
) as Record<MarketplaceNature, string>

const reachLabels = Object.fromEntries(
  MARKETPLACE_REACH_VALUES.map((reach) => [reach, t(MARKETPLACE_REACH_LABEL_KEYS[reach])]),
) as Record<MarketplaceReach, string>

const reportReasonLabels = Object.fromEntries(
  MARKETPLACE_REPORT_REASONS.map((reason) => [
    reason,
    t(MARKETPLACE_REPORT_REASON_LABEL_KEYS[reason]),
  ]),
) as Record<string, string>

export const MARKETPLACE_ADMIN_LABELS = {
  pageTitle: 'Marktplatz',
  pageDescription: `Sachen und Hilfe unter ${BRAND.clientTermPlural}. Gemeldete Inserate stehen oben.`,
  emptyTitle: 'Noch keine Meldungen.',
  hide: 'Ausblenden',
  unhide: 'Wieder einblenden',
  hiddenBadge: 'Ausgeblendet',
  hiddenReasonLabel: 'Grund (optional)',
  hiddenReasonPlaceholder: 'Warum wird die Meldung ausgeblendet?',
  postedBy: 'Von',
  claimedBy: 'Übernommen von',
  unit: 'Einheit',
  reach: reachLabels,
  reachLabel: 'Sichtbar für',
  priceOnRequest: 'Preis nach Absprache',
  free: 'Gratis',
  swapWish: 'Im Tausch gewünscht',
  expired: 'Abgelaufen',
  photoAlt: 'Foto zum Inserat',
  reportsTitle: 'Meldungen',
  openReports: (count: number) => (count === 1 ? '1 offene Meldung' : `${count} offene Meldungen`),
  reportReason: reportReasonLabels,
  reportResolved: 'erledigt',
  dismissReports: 'Meldungen erledigt',
  hiddenReasonShown: 'Grund',
  kind: kindLabels,
  category: categoryLabels,
  nature: natureLabels,
  status: {
    OPEN: 'Offen',
    CLAIMED: 'Übernommen',
    CLOSED: 'Abgeschlossen',
  },
} as const
