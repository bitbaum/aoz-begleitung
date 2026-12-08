/**
 * Print colour tokens — the palette of documents that leave the product.
 *
 * The CV PDF is drawn by @react-pdf/renderer, which cannot read CSS custom
 * properties, so its colours must be literal values. They are deliberately
 * NOT the app's theme: a CV is printed and photocopied, so it is near-black
 * on white whatever the app looks like. The design-system test exempts this
 * file by name, so the exemption is visible rather than implicit.
 */
export const PRINT_COLORS = {
  /** Body text and headings. */
  ink: '#111111',
  /** Periods, contact line, secondary lines. */
  muted: '#555555',
  /** Hairline under section titles. */
  rule: '#cccccc',
} as const
